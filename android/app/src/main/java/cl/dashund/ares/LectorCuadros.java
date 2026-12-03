package cl.dashund.ares;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageFormat;
import android.graphics.Matrix;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.YuvImage;
import android.media.Image;
import android.os.Debug;
import android.os.PowerManager;
import android.os.SystemClock;

import androidx.annotation.OptIn;
import androidx.camera.core.ExperimentalGetImage;
import androidx.camera.core.ImageProxy;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.google.android.gms.tasks.Task;
import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.barcode.BarcodeScanner;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import org.json.JSONException;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

/**
 * La lectura de cada cuadro del escáner en vivo (spec 028): los códigos y los renglones de
 * texto que lee ML Kit, ya derechos. Salió de EscanerVivoPlugin en la spec 036 (el plugin
 * pasaba de las 600 líneas) y suma lo que tarda cada parte, para Diagnóstico: ML Kit
 * (`msLector`) y armar el resultado (`msArmar`), el número de cuadro (`n`) y, cada
 * CADA_CUANTOS_ESTADO cuadros, el estado térmico y la memoria nativa.
 *
 * Con `enVuelo` 2 (spec 036; Diagnóstico → «Cuadros a la vez», apagado hasta medirlo) se
 * leen dos cuadros a la vez: el plano Y se copia a un búfer propio (con el color neutro,
 * que para leer texto no importa), el cuadro se suelta al tiro, así la cámara entrega el
 * siguiente, y cada búfer lo lee su propio lector, con su propio hilo. Si los dos están
 * ocupados, el cuadro se bota. Sirve solo si ML Kit de verdad lee los dos a la vez:
 * Diagnóstico mide el solape. Solo para el texto: con códigos de barras (la etiqueta) va de
 * a uno, como siempre.
 *
 * Ningún dato de un cuadro se escribe en el log: trae el nombre y el teléfono de una persona.
 */
final class LectorCuadros {

    /** A quién se le entrega cada cuadro leído (el evento "cuadro" del plugin). */
    interface Salida {
        void cuadro(JSObject evento);
    }

    /** Quien espera la foto del paquete sacada del cuadro (fotos del dueño, 2026-11-25). */
    interface AlFoto {
        void lista(byte[] jpeg, JSArray codigos, String texto);

        void fallo(String motivo);
    }

    /** La foto del paquete sacada del cuadro: el lado mayor, como la foto que guarda la web
     *  (foto.ts), y la calidad del JPEG. */
    private static final int LADO_FOTO = 1600;
    private static final int CALIDAD_FOTO = 85;

    /** Cada cuántos cuadros van el estado térmico y la memoria: es una consulta al sistema. */
    private static final int CADA_CUANTOS_ESTADO = 30;

    private final Context contexto;
    /** Null: no se buscan códigos (la nómina). */
    private final BarcodeScanner codigos;
    private final TextRecognizer lector;
    /** El hilo del análisis de CameraX: ahí se arma el resultado, no en el de la pantalla. */
    private final ExecutorService hilo;
    private final Salida salida;
    /** Con enVuelo 2: los dos lectores de los búferes (el primero es `lector`) y sus hilos. */
    private final TextRecognizer[] lectores;
    private final ExecutorService[] hilos;
    private final byte[][] buferes;
    private final ConcurrentLinkedQueue<Integer> libres = new ConcurrentLinkedQueue<>();
    private final AtomicInteger secuencia = new AtomicInteger();
    /** Del cuadro ya derecho (las cajas que van a la web) al sensor. La pone cada cuadro. */
    private volatile Matrix derechoASensor;
    /** El tamaño del último cuadro ya derecho. */
    private volatile int ancho;
    private volatile int alto;
    private volatile boolean cerrado;
    /** El giro que se le suma al texto (0, 90, 180 o 270): la etiqueta al revés o de costado. El
     *  código de barras se lee en cualquier sentido; el texto al revés sale ilegible (6 de las 20
     *  fotos del dueño, 2026-11-25). Lo pide la web (sesion-viva.ts). Las cajas de los renglones
     *  quedan en el cuadro girado: la etiqueta no las usa, y la nómina nunca gira. */
    private volatile int giroTexto;
    /** Cuándo se vio el último código de barras (reloj del sistema; 0: ninguno todavía). El
     *  plugin reenfoca al centro si pasa un rato sin ver ninguno (APK 1.17.0). */
    private volatile long ultimoCodigo;
    /** Cuándo se leyó por última vez un cuadro con texto de etiqueta (varios renglones): la cámara
     *  está enfocada aunque el código no se lea (dañado, la OF escrita a mano). */
    private volatile long ultimoTexto;
    /** Cuándo se leyó por última vez un número de 9 dígitos (una OF): la letra chica de la nómina
     *  está nítida. El foco fijo de la nómina se decide con esto y no con los renglones: con 5
     *  renglones de letra grande quedaba fijo con la chica borrosa (ensayo 2026-12-03). */
    private volatile long ultimoNumero;
    private static final java.util.regex.Pattern NUEVE_DIGITOS = java.util.regex.Pattern.compile("[0-9]{9}");
    /** El foco de la nómina está fijo (lo pone el plugin): va en cada cuadro para verlo. */
    volatile boolean focoFijo;
    /** Cuántos renglones leyó el último cuadro: la medida de nitidez del foco fijo de la nómina. */
    volatile int ultimosRenglones;
    /** Con tantos renglones leídos, el cuadro está nítido. */
    private static final int RENGLONES_NITIDO = 5;
    /** La foto del paquete pedida: la entrega el próximo cuadro leído. */
    private final AtomicReference<AlFoto> fotoPedida = new AtomicReference<>();

    LectorCuadros(Context contexto, BarcodeScanner codigos, TextRecognizer lector, ExecutorService hilo, int enVuelo, Salida salida) {
        this.contexto = contexto;
        this.codigos = codigos;
        this.lector = lector;
        this.hilo = hilo;
        this.salida = salida;
        if (enVuelo >= 2 && codigos == null) {
            ExecutorService otroHilo = Executors.newSingleThreadExecutor();
            // Otro lector con su propio hilo: con las mismas opciones ML Kit podría usar el
            // mismo detector y leer de a uno.
            TextRecognizer otro = TextRecognition.getClient(new TextRecognizerOptions.Builder().setExecutor(otroHilo).build());
            lectores = new TextRecognizer[] { lector, otro };
            hilos = new ExecutorService[] { hilo, otroHilo };
            buferes = new byte[2][];
            libres.add(0);
            libres.add(1);
        } else {
            lectores = null;
            hilos = null;
            buferes = null;
        }
    }

    /** Cuántos cuadros se leen a la vez. */
    int enVuelo() {
        return lectores != null ? lectores.length : 1;
    }

    Matrix derechoASensor() {
        return derechoASensor;
    }

    int ancho() {
        return ancho;
    }

    int alto() {
        return alto;
    }

    /** Suelta lo que creó esta lectura (el otro lector y su hilo). El lector, los códigos y
     *  el hilo del análisis son del plugin, que los cierra. */
    void cerrar() {
        cerrado = true;
        AlFoto pendiente = fotoPedida.getAndSet(null);
        if (pendiente != null) pendiente.fallo("sin_camara");
        if (lectores != null) {
            lectores[1].close();
            hilos[1].shutdown();
        }
    }

    /** Cuánto hace que no se ve un código de barras ni un cuadro con texto de etiqueta (muy largo si
     *  nunca). Con el código dañado (la OF escrita a mano) el texto se seguía leyendo y la cámara
     *  reenfocaba igual cada 2,5 s, desenfocando la etiqueta un momento (2026-12-01). */
    long msSinNitidez() {
        long ultimo = Math.max(ultimoCodigo, ultimoTexto);
        return ultimo == 0 ? Long.MAX_VALUE : SystemClock.elapsedRealtime() - ultimo;
    }

    /** Cuánto hace que no se lee una OF (muy largo si nunca). */
    long msSinNumeros() {
        return ultimoNumero == 0 ? Long.MAX_VALUE : SystemClock.elapsedRealtime() - ultimoNumero;
    }

    void girarTexto(int grados) {
        giroTexto = ((Math.round(grados / 90f) * 90) % 360 + 360) % 360;
    }

    /** La foto del paquete: el próximo cuadro leído la entrega, con sus códigos y su texto. Una
     *  pedida antes que no alcanzó a salir se suelta (la web ya no la espera). */
    void pedirFoto(AlFoto alFoto) {
        AlFoto anterior = fotoPedida.getAndSet(alFoto);
        if (anterior != null) anterior.fallo("otra_foto");
        if (cerrado) {
            AlFoto pendiente = fotoPedida.getAndSet(null);
            if (pendiente != null) pendiente.fallo("sin_camara");
        }
    }

    /** Un cuadro de CameraX. El cuadro se suelta al terminar (o, con dos a la vez, apenas se
     *  copia), así ML Kit nunca acumula cuadros atrasados. */
    @OptIn(markerClass = ExperimentalGetImage.class)
    void analizar(ImageProxy cuadro) {
        Image imagen = cuadro.getImage();
        if (imagen == null || cerrado) {
            cuadro.close();
            return;
        }
        long inicio = SystemClock.elapsedRealtime();
        int giro = cuadro.getImageInfo().getRotationDegrees();
        boolean acostado = giro == 90 || giro == 270;
        int anchoDerecho = acostado ? cuadro.getHeight() : cuadro.getWidth();
        int altoDerecho = acostado ? cuadro.getWidth() : cuadro.getHeight();
        derechoASensor = derechoASensor(cuadro, giro);
        ancho = anchoDerecho;
        alto = altoDerecho;
        int n = secuencia.incrementAndGet();
        if (lectores != null) {
            aLaVez(cuadro, imagen, giro, n, inicio, anchoDerecho, altoDerecho);
            return;
        }
        InputImage entrada = InputImage.fromMediaImage(imagen, giro);
        int extra = giroTexto;
        int giroDelTexto = (giro + extra) % 360;
        InputImage entradaTexto = extra == 0 ? entrada : InputImage.fromMediaImage(imagen, giroDelTexto);
        Task<List<Barcode>> conCodigos;
        Task<Text> conTexto;
        try {
            conCodigos = codigos != null ? codigos.process(entrada) : Tasks.forResult(Collections.emptyList());
            conTexto = lector.process(entradaTexto);
        } catch (RuntimeException apagado) {
            cuadro.close();
            return;
        }
        // El resultado se arma en el hilo del análisis, no en el de la pantalla: con la
        // cámara encendida cada redibujo de la WebView lo ocupa 1 a 5 s (spec 028), y el
        // cuadro siguiente no entra hasta soltar este (medido el 2026-11-15: 3 cuadros
        // por segundo con la pantalla cambiando, contra ~8).
        Executor fueraDePantalla = tarea -> {
            try {
                hilo.execute(tarea);
            } catch (RejectedExecutionException apagado) {
                tarea.run();
            }
        };
        Tasks.whenAllComplete(conCodigos, conTexto).addOnCompleteListener(fueraDePantalla, listo -> {
            try {
                long msLector = SystemClock.elapsedRealtime() - inicio;
                // La imagen sigue abierta hasta soltar el cuadro: con ella se mide el color de
                // los íconos de la lista de Starken (ColorIconos, spec 045).
                if (!cerrado) salida.cuadro(evento(n, inicio, msLector, conCodigos, conTexto, anchoDerecho, altoDerecho, imagen, giroDelTexto, extra));
                AlFoto alFoto = fotoPedida.getAndSet(null);
                if (alFoto != null) entregarFoto(alFoto, imagen, giro, conCodigos, conTexto);
            } finally {
                cuadro.close();
            }
        });
    }

    /** La foto del paquete sacada de este cuadro (todavía abierto): JPEG derecho de a lo más
     *  LADO_FOTO, con los códigos y el texto que leyó ML Kit en él. Sin la foto en alta, el
     *  V2430 da cuadros de 1920×1080 en vez de 720×960 y la cámara no se congela al sacarla
     *  (fotos del dueño, 2026-11-25). Ningún dato de la foto se escribe en el log. */
    private static void entregarFoto(AlFoto alFoto, Image imagen, int giro, Task<List<Barcode>> conCodigos, Task<Text> conTexto) {
        Bitmap cuadro = null;
        Bitmap derecha = null;
        try {
            int w = imagen.getWidth();
            int h = imagen.getHeight();
            ByteArrayOutputStream comoJpeg = new ByteArrayOutputStream();
            new YuvImage(nv21(imagen), ImageFormat.NV21, w, h, null).compressToJpeg(new Rect(0, 0, w, h), 90, comoJpeg);
            byte[] crudo = comoJpeg.toByteArray();
            cuadro = BitmapFactory.decodeByteArray(crudo, 0, crudo.length);
            float escala = Math.min(1f, (float) LADO_FOTO / Math.max(w, h));
            Matrix m = new Matrix();
            m.postScale(escala, escala);
            m.postRotate(giro);
            derecha = Bitmap.createBitmap(cuadro, 0, 0, cuadro.getWidth(), cuadro.getHeight(), m, true);
            ByteArrayOutputStream salida = new ByteArrayOutputStream();
            derecha.compress(Bitmap.CompressFormat.JPEG, CALIDAD_FOTO, salida);
            JSArray valores = new JSArray();
            if (conCodigos != null && conCodigos.isSuccessful()) {
                for (Barcode codigo : conCodigos.getResult()) {
                    if (codigo.getRawValue() != null) valores.put(codigo.getRawValue());
                }
            }
            alFoto.lista(salida.toByteArray(), valores, conTexto.isSuccessful() ? conTexto.getResult().getText() : "");
        } catch (RuntimeException ilegible) {
            alFoto.fallo("captura_ilegible");
        } finally {
            if (derecha != null && derecha != cuadro) derecha.recycle();
            if (cuadro != null) cuadro.recycle();
        }
    }

    /** YUV_420_888 → NV21 (Y y después V y U intercalados), con los pasos de cada plano. */
    private static byte[] nv21(Image imagen) {
        int w = imagen.getWidth();
        int h = imagen.getHeight();
        byte[] salida = new byte[w * h * 3 / 2];
        Image.Plane[] planos = imagen.getPlanes();
        ByteBuffer y = planos[0].getBuffer();
        int filaY = planos[0].getRowStride();
        int pos = 0;
        for (int fila = 0; fila < h; fila++) {
            y.position(fila * filaY);
            y.get(salida, pos, w);
            pos += w;
        }
        ByteBuffer u = planos[1].getBuffer();
        ByteBuffer v = planos[2].getBuffer();
        int filaU = planos[1].getRowStride();
        int pasoU = planos[1].getPixelStride();
        int filaV = planos[2].getRowStride();
        int pasoV = planos[2].getPixelStride();
        for (int fila = 0; fila < h / 2; fila++) {
            for (int col = 0; col < w / 2; col++) {
                salida[pos++] = v.get(fila * filaV + col * pasoV);
                salida[pos++] = u.get(fila * filaU + col * pasoU);
            }
        }
        return salida;
    }

    /** Dos cuadros a la vez: se copia el plano Y (el brillo) a un búfer libre y se suelta el
     *  cuadro; sin búfer libre, el cuadro se bota. */
    @OptIn(markerClass = ExperimentalGetImage.class)
    private void aLaVez(ImageProxy cuadro, Image imagen, int giro, int n, long inicio, int anchoDerecho, int altoDerecho) {
        Integer ranura = libres.poll();
        if (ranura == null) {
            cuadro.close();
            return;
        }
        int w = cuadro.getWidth();
        int h = cuadro.getHeight();
        byte[] bufer = buferes[ranura];
        if (bufer == null || bufer.length != w * h * 3 / 2) {
            bufer = new byte[w * h * 3 / 2];
            // El color neutro: para leer texto basta el brillo.
            Arrays.fill(bufer, w * h, bufer.length, (byte) 0x80);
            buferes[ranura] = bufer;
        }
        try {
            Image.Plane plano = imagen.getPlanes()[0];
            ByteBuffer brillo = plano.getBuffer();
            int paso = plano.getRowStride();
            for (int fila = 0; fila < h; fila++) {
                brillo.position(fila * paso);
                brillo.get(bufer, fila * w, w);
            }
        } catch (RuntimeException ilegible) {
            libres.offer(ranura);
            return;
        } finally {
            cuadro.close();
        }
        Task<Text> conTexto;
        try {
            conTexto = lectores[ranura].process(InputImage.fromByteArray(bufer, w, h, giro, InputImage.IMAGE_FORMAT_NV21));
        } catch (RuntimeException apagado) {
            libres.offer(ranura);
            return;
        }
        int r = ranura;
        Executor suHilo = tarea -> {
            try {
                hilos[r].execute(tarea);
            } catch (RejectedExecutionException apagado) {
                tarea.run();
            }
        };
        conTexto.addOnCompleteListener(suHilo, listo -> {
            try {
                long msLector = SystemClock.elapsedRealtime() - inicio;
                // El búfer copiado no trae el color (el plano Y solo): sin íconos.
                if (!cerrado) salida.cuadro(evento(n, inicio, msLector, null, conTexto, anchoDerecho, altoDerecho, null, giro, 0));
            } finally {
                libres.offer(r);
            }
        });
    }

    private JSObject evento(int n, long inicio, long msLector, Task<List<Barcode>> conCodigos, Task<Text> conTexto, int anchoDerecho, int altoDerecho, Image imagen, int giro, int extraTexto) {
        long armar = SystemClock.elapsedRealtime();
        JSArray valores = new JSArray();
        // APK 1.17.0 (dueño, 2026-12-01: «el mejor escáner de etiquetas»): cada código con su caja,
        // en el mismo dibujo derecho que los renglones (sin giro extra del texto). Con ella la web
        // se queda solo con el texto de la etiqueta de ese código (posicion.ts).
        JSArray cajas = new JSArray();
        if (conCodigos != null && conCodigos.isSuccessful()) {
            for (Barcode codigo : conCodigos.getResult()) {
                if (codigo.getRawValue() == null) continue;
                valores.put(codigo.getRawValue());
                Rect caja = codigo.getBoundingBox();
                if (caja == null) continue;
                JSObject conCaja = new JSObject();
                conCaja.put("valor", codigo.getRawValue());
                conCaja.put("x", caja.left);
                conCaja.put("y", caja.top);
                conCaja.put("ancho", caja.width());
                conCaja.put("alto", caja.height());
                cajas.put(conCaja);
            }
        }
        if (valores.length() > 0) ultimoCodigo = SystemClock.elapsedRealtime();
        JSArray renglones = new JSArray();
        if (conTexto.isSuccessful()) {
            for (Text.TextBlock bloque : conTexto.getResult().getTextBlocks()) {
                for (Text.Line linea : bloque.getLines()) {
                    Rect caja = linea.getBoundingBox();
                    JSObject renglon = new JSObject();
                    renglon.put("texto", linea.getText());
                    renglon.put("x", caja != null ? caja.left : 0);
                    renglon.put("y", caja != null ? caja.top : 0);
                    renglon.put("ancho", caja != null ? caja.width() : 0);
                    renglon.put("alto", caja != null ? caja.height() : 0);
                    JSArray numeros = numerosLargos(linea);
                    if (numeros.length() > 0 && NUEVE_DIGITOS.matcher(linea.getText()).find()) ultimoNumero = SystemClock.elapsedRealtime();
                    if (numeros.length() > 0) renglon.put("numeros", numeros);
                    JSArray iconos = ColorIconos.delRenglon(linea, imagen, giro);
                    if (iconos != null) renglon.put("iconos", iconos);
                    renglones.put(renglon);
                }
            }
        }
        if (renglones.length() >= RENGLONES_NITIDO) ultimoTexto = SystemClock.elapsedRealtime();
        ultimosRenglones = renglones.length();
        JSObject evento = new JSObject();
        evento.put("codigos", valores);
        evento.put("cajasCodigos", cajas);
        evento.put("giroTexto", extraTexto);
        evento.put("renglones", renglones);
        evento.put("focoFijo", focoFijo);
        evento.put("ancho", anchoDerecho);
        evento.put("alto", altoDerecho);
        evento.put("n", n);
        evento.put("msLector", msLector);
        if (n % CADA_CUANTOS_ESTADO == 1) {
            evento.put("termico", termico());
            evento.put("nativoMB", Debug.getNativeHeapAllocatedSize() / (1024 * 1024));
        }
        long fin = SystemClock.elapsedRealtime();
        evento.put("msArmar", fin - armar);
        evento.put("ms", fin - inicio);
        return evento;
    }

    /** El estado térmico del teléfono (0 normal … 6 apagándose): un teléfono caliente baja
     *  la velocidad de la lectura. -1 si no se sabe. */
    private int termico() {
        PowerManager energia = (PowerManager) contexto.getSystemService(Context.POWER_SERVICE);
        return energia != null ? energia.getCurrentThermalStatus() : -1;
    }

    /** Las palabras con dígitos de un renglón con 7 dígitos o más (una OF, un teléfono), con la
     *  confianza de ML Kit en cada carácter: el barrido de la nómina no deja votar a un dígito
     *  leído con poca confianza (dueño, 2026-11-11: «hay errores en números»), y la etiqueta no
     *  vota un celular con un dígito dudoso. Antes solo las palabras de 7 o más: el teléfono impreso
     *  en grupos («+56 9 1234 5678») quedaba sin confianza (APK 1.17.0, 2026-12-02). Solo esos
     *  renglones, para no cargar cada cuadro. */
    static JSArray numerosLargos(Text.Line linea) {
        JSArray numeros = new JSArray();
        String delRenglon = linea.getText();
        int enElRenglon = 0;
        for (int i = 0; i < delRenglon.length(); i++) if (Character.isDigit(delRenglon.charAt(i))) enElRenglon++;
        if (enElRenglon < 7) return numeros;
        for (Text.Element palabra : linea.getElements()) {
            String texto = palabra.getText();
            int digitos = 0;
            for (int i = 0; i < texto.length(); i++) if (Character.isDigit(texto.charAt(i))) digitos++;
            if (digitos == 0) continue;
            List<Text.Symbol> simbolos = palabra.getSymbols();
            StringBuilder caracteres = new StringBuilder();
            JSArray confianzas = new JSArray();
            for (Text.Symbol s : simbolos) {
                caracteres.append(s.getText());
                try {
                    confianzas.put((double) s.getConfidence());
                } catch (JSONException e) {
                    confianzas.put(0);
                }
            }
            JSObject numero = new JSObject();
            numero.put("texto", caracteres.toString());
            numero.put("confianzas", confianzas);
            numeros.put(numero);
        }
        return numeros;
    }

    /** Del cuadro ya derecho (como lo leyó ML Kit, girado `giro`) al sensor: se deshace
     *  el giro y se pasa del búfer al sensor. Null si la cámara no da la del búfer. */
    private static Matrix derechoASensor(ImageProxy cuadro, int giro) {
        Matrix bufferADerecho = new Matrix();
        bufferADerecho.setRotate(giro);
        RectF limites = new RectF(0, 0, cuadro.getWidth(), cuadro.getHeight());
        bufferADerecho.mapRect(limites);
        bufferADerecho.postTranslate(-limites.left, -limites.top);
        Matrix resultado = new Matrix();
        Matrix bufferASensor = new Matrix();
        if (!bufferADerecho.invert(resultado)) return null;
        if (!cuadro.getImageInfo().getSensorToBufferTransformMatrix().invert(bufferASensor)) return null;
        resultado.postConcat(bufferASensor);
        return resultado;
    }
}
