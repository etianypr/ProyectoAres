package cl.dashund.ares;

import android.Manifest;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Rect;
import android.graphics.RectF;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.CaptureResult;
import android.hardware.camera2.TotalCaptureResult;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Base64;
import android.util.Range;
import android.util.Rational;
import android.util.Size;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;

import androidx.annotation.OptIn;
import androidx.camera.camera2.interop.Camera2CameraControl;
import androidx.camera.camera2.interop.Camera2CameraInfo;
import androidx.camera.camera2.interop.Camera2Interop;
import androidx.camera.camera2.interop.CaptureRequestOptions;
import androidx.camera.camera2.interop.ExperimentalCamera2Interop;
import androidx.camera.core.Camera;
import androidx.camera.core.CameraInfo;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.ExposureState;
import androidx.camera.core.FocusMeteringAction;
import androidx.camera.core.MeteringPoint;
import androidx.camera.core.ImageAnalysis;
import androidx.camera.core.ImageCapture;
import androidx.camera.core.ImageCaptureException;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.Preview;
import androidx.camera.core.UseCaseGroup;
import androidx.camera.core.ViewPort;
import androidx.camera.core.resolutionselector.AspectRatioStrategy;
import androidx.camera.core.resolutionselector.ResolutionSelector;
import androidx.camera.core.resolutionselector.ResolutionStrategy;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import androidx.core.content.ContextCompat;
import androidx.lifecycle.LifecycleOwner;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.gms.tasks.Task;
import com.google.android.gms.tasks.Tasks;
import com.google.common.util.concurrent.ListenableFuture;
import com.google.mlkit.vision.barcode.BarcodeScanner;
import com.google.mlkit.vision.barcode.BarcodeScannerOptions;
import com.google.mlkit.vision.barcode.BarcodeScanning;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Escáner de etiquetas en vivo (spec 028). La cámara queda DEBAJO de la WebView, que
 * se vuelve transparente: la pantalla la sigue dibujando ARES (React), y la WebView
 * sigue al frente, así no se congela como cuando queda atrás (spec 020). Mismo
 * patrón que startScan de @capacitor-mlkit/barcode-scanning (Apache-2.0).
 *
 * Por cada cuadro manda el evento "cuadro": los códigos que vio ML Kit y los
 * renglones de texto con su caja, ya derechos. Todo en el teléfono, sin red. Ningún
 * dato de un cuadro se escribe en el log: trae el nombre y el teléfono de una
 * persona.
 */
@CapacitorPlugin(
    name = "EscanerVivo",
    permissions = { @Permission(alias = "camara", strings = { Manifest.permission.CAMERA }) }
)
public class EscanerVivoPlugin extends Plugin {

    /** Cuadros de análisis: la letra chica de la etiqueta necesita píxeles (spec 028, medir). */
    private static final Size RESOLUCION = new Size(1920, 1080);

    /** La captura en alta: la foto del paquete y una lectura más fina (spec 028). */
    private static final int LADO_CAPTURA = 2400;

    private ProcessCameraProvider proveedor;
    private Camera camara;
    /** Reenfocar al centro del recuadro cuando pasa un rato sin ver un código ni texto de etiqueta
     *  (APK 1.17.0): con el autoenfoque continuo, una etiqueta chica o cerca quedaba borrosa y su
     *  código no se leía. Si el texto se lee, está enfocada y no se toca (la OF escrita a mano).
     *  Espaciado (ensayo en el V2430, 2026-12-03): apuntando a otra cosa reenfocaba cada 2,5 s sin
     *  parar; ahora 2,5 → 5 → 10 s mientras no se lea nada, y vuelve a empezar al leer algo. */
    private final Handler enfoque = new Handler(Looper.getMainLooper());
    private static final long SIN_CODIGO_MS = 2000;
    private static final long CADA_ENFOQUE_MS = 2500;
    private static final long ENFOQUE_MAX_MS = 10000;
    private long proximoEnfoque;
    private long esperaEnfoque = CADA_ENFOQUE_MS;
    /** Dónde enfocar, en coordenadas de la vista previa: el centro del recuadro de la web
     *  (`enfocar`). null: el centro de la vista. */
    private volatile float[] puntoEnfoque;
    /** El enfoque de la nómina (ensayo en el V2430, 2026-12-03: «no paraba de desenfocarse», y con
     *  el foco fijado al centro «muy desenfocado siempre»). Se elige desde la web para medirlo con la
     *  misma nómina: "continuo" (el de CameraX), "video" (continuo más suave, sin barridos
     *  bruscos), "fijo" (al leerse nítida, el lente se queda donde está, sin volver a buscar; se
     *  suelta si deja de leerse) y "tocar" (enfoca al centro al leerse nítida y se queda ahí). */
    private static final long CADA_NOMINA_MS = 500;
    private String enfoqueNomina = "";
    private boolean fijado;
    /** El estado del autoenfoque del último cuadro (CONTROL_AF_STATE): «fijo» congela el lente solo
     *  cuando el continuo dice que terminó de enfocar (medido 2026-12-03: congelado a la primera OF
     *  leída, el lente quedaba a medio camino y la letra chica salía borrosa). */
    private volatile int estadoAf = -1;
    /** A qué distancia está enfocado el lente (dioptrías, LENS_FOCUS_DISTANCE del último cuadro):
     *  «fijo» lo deja ahí con el enfoque manual. Con el modo AUTO sin disparo, el V2430 movía el
     *  lente a su posición de reposo y todo salía borroso (medido 2026-12-03). */
    private volatile Float distanciaFoco;
    /** Lo mejor que se leyó hace poco (renglones por cuadro, decae 10 % cada medio segundo), lo que
     *  se leía al fijar y cuántas veces seguidas se leyó mucho menos: «fijo» congela en un cuadro tan
     *  nítido como el mejor reciente y suelta si la lectura cae (medido 2026-12-03: congelando apenas
     *  el continuo decía «enfocado», una corrida leyó 2,7 renglones exactos por cuadro y otra 6,3). */
    private int mejorReciente;
    private int renglonesAlFijar;
    private int caidas;
    private final Runnable reenfocar = new Runnable() {
        @Override
        public void run() {
            if (camara == null || vista == null || lectura == null) return;
            long sin = lectura.msSinNitidez();
            if (!enfoqueNomina.isEmpty()) {
                // La nómina: nítida es leer OF (9 dígitos), no solo renglones.
                sin = lectura.msSinNumeros();
                boolean enfocado = estadoAf == CaptureResult.CONTROL_AF_STATE_PASSIVE_FOCUSED
                    || estadoAf == CaptureResult.CONTROL_AF_STATE_FOCUSED_LOCKED;
                int renglones = lectura.ultimosRenglones;
                mejorReciente = Math.max(mejorReciente * 9 / 10, renglones);
                boolean tocar = "tocar".equals(enfoqueNomina);
                boolean nitido = renglones >= 5 && renglones * 10 >= mejorReciente * 9;
                if (!fijado && sin < 2 * CADA_NOMINA_MS && (tocar || (enfocado && nitido))) {
                    if (tocar) enfocarCentro(false);
                    else congelarFoco(true);
                    fijado = true;
                    renglonesAlFijar = renglones;
                    caidas = 0;
                } else if (fijado) {
                    caidas = !tocar && renglones * 10 < renglonesAlFijar * 6 ? caidas + 1 : 0;
                    if (sin > SIN_CODIGO_MS || caidas >= 3) {
                        if (tocar) soltarEnfoque();
                        else congelarFoco(false);
                        fijado = false;
                        mejorReciente = 0;
                    }
                }
                lectura.focoFijo = fijado;
                enfoque.postDelayed(this, CADA_NOMINA_MS);
                return;
            }
            long ahora = SystemClock.elapsedRealtime();
            if (sin <= SIN_CODIGO_MS) {
                esperaEnfoque = CADA_ENFOQUE_MS;
                proximoEnfoque = 0;
            } else if (ahora >= proximoEnfoque) {
                enfocarCentro(true);
                proximoEnfoque = ahora + esperaEnfoque;
                esperaEnfoque = Math.min(ENFOQUE_MAX_MS, esperaEnfoque * 2);
            }
            enfoque.postDelayed(this, CADA_ENFOQUE_MS);
        }
    };
    private ImageCapture captura;
    private PreviewView vista;
    private MarcasEscaner marcas;
    private BarcodeScanner codigos;
    private TextRecognizer lector;
    private ExecutorService hilo;
    /** La lectura de cada cuadro (LectorCuadros.java, spec 036). Sabe, por cada cuadro, cómo
     *  pasar del cuadro ya derecho (las cajas que van a la web) al sensor: con la del sensor
     *  a la vista previa, las marcas de la web quedan encima del texto aunque la vista previa
     *  y el análisis tengan otra forma. */
    private volatile LectorCuadros lectura;
    /** La foto del paquete sale del cuadro que se está leyendo, sin `ImageCapture` (opción
     *  `foto: "cuadro"`, fotos del dueño 2026-11-25): con las tres salidas el V2430 bajaba los
     *  cuadros a 720×960 y sacar la foto en alta congelaba la cámara unos segundos. */
    private volatile boolean fotoDelCuadro;

    @PluginMethod
    public void iniciar(PluginCall call) {
        if (getPermissionState("camara") != PermissionState.GRANTED) {
            requestPermissionForAlias("camara", call, "trasPermisoCamara");
            return;
        }
        getActivity().runOnUiThread(() -> arrancar(call));
    }

    @PermissionCallback
    private void trasPermisoCamara(PluginCall call) {
        if (getPermissionState("camara") != PermissionState.GRANTED) {
            call.reject("permiso_denegado");
            return;
        }
        getActivity().runOnUiThread(() -> arrancar(call));
    }

    @PluginMethod
    public void detener(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            apagar();
            call.resolve();
        });
    }

    @Override
    protected void handleOnDestroy() {
        apagar();
    }

    @PluginMethod
    public void linterna(PluginCall call) {
        Boolean encendida = call.getBoolean("encendida", false);
        getActivity().runOnUiThread(() -> {
            if (camara == null || !camara.getCameraInfo().hasFlashUnit()) {
                call.reject("sin_linterna");
                return;
            }
            camara.getCameraControl().enableTorch(Boolean.TRUE.equals(encendida));
            call.resolve();
        });
    }

    /** El texto de los cuadros siguientes se lee con este giro extra (0, 90, 180 o 270): la
     *  etiqueta al revés o de costado. Decide la web (sesion-viva.ts). */
    @PluginMethod
    public void girarTexto(PluginCall call) {
        Integer grados = call.getInt("grados", 0);
        LectorCuadros lecturaAhora = lectura;
        if (lecturaAhora != null) lecturaAhora.girarTexto(grados != null ? grados : 0);
        call.resolve();
    }

    /** Enfoca por un momento en el recuadro, con la exposición (APK 1.19.0). Con la etiqueta abierta,
     *  el código y la letra grande se leen aunque estén borrosos, así que `reenfocar` no corría nunca
     *  y la letra chica (el teléfono) quedaba en manos del continuo de CameraX (revisión del
     *  2026-12-04). La web lo pide cada pocos segundos mientras falten el nombre o el teléfono, con
     *  `zona`: el recuadro en fracciones de la WebView (sin ella, el centro de la vista). Desde ahí
     *  también enfoca `reenfocar`: el centro de la pantalla quedaba bajo el recuadro con la tarjeta
     *  de la etiqueta abierta. */
    @PluginMethod
    public void enfocar(PluginCall call) {
        JSObject zona = call.getObject("zona");
        getActivity().runOnUiThread(() -> {
            View web = getBridge().getWebView();
            if (zona != null && web != null && vista != null && web.getWidth() > 0 && web.getHeight() > 0) {
                // La vista previa y la WebView comparten el padre (ver `marcar`).
                float x = web.getLeft() - vista.getLeft() + (float) (zona.optDouble("x", 0) + zona.optDouble("ancho", 1) / 2) * web.getWidth();
                float y = web.getTop() - vista.getTop() + (float) (zona.optDouble("y", 0) + zona.optDouble("alto", 1) / 2) * web.getHeight();
                puntoEnfoque = new float[] { x, y };
            }
            enfocarCentro(true);
            call.resolve();
        });
    }

    /** Vibración corta: la etiqueta quedó leída (spec 028). El sonido lo hace la
     *  web (sonidos-escaner.ts, el que eligió el dueño), así no suena doble. */
    @PluginMethod
    public void avisar(PluginCall call) {
        Vibrator vibrador = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
        if (vibrador != null && vibrador.hasVibrator()) vibrador.vibrate(VibrationEffect.createOneShot(90, VibrationEffect.DEFAULT_AMPLITUDE));
        call.resolve();
    }

    /** Los recuadros de lo que está leyendo (la nómina, dueño 2026-11-11): la web manda
     *  las cajas del cuadro, en sus coordenadas ya derechas, con su tipo
     *  ("confirmada", "leyendo", "hueco" o "texto") y la etiqueta que va arriba (la OF), y
     *  se dibujan encima de la vista previa.
     *
     *  Spec 036: también las flechas a lo que falta (`flechas`: sentido, tipo y etiqueta),
     *  que van dentro de `zona`, la parte del recuadro que no tapa la pantalla (en
     *  fracciones de la WebView). Responde `pantalla`: dónde cae el cuadro entero en la
     *  WebView, en fracciones, para que la web sepa qué encargos se ven en el recuadro. Lo
     *  nuevo se lee con opt: si viene mal, los recuadros se dibujan igual. */
    @PluginMethod
    public void marcar(PluginCall call) {
        JSArray cajas = call.getArray("cajas");
        List<float[]> rects = new ArrayList<>();
        List<String> tipos = new ArrayList<>();
        List<String> etiquetas = new ArrayList<>();
        try {
            for (int i = 0; cajas != null && i < cajas.length(); i++) {
                JSONObject c = cajas.getJSONObject(i);
                float x = (float) c.getDouble("x");
                float y = (float) c.getDouble("y");
                rects.add(new float[] { x, y, x + (float) c.getDouble("ancho"), y + (float) c.getDouble("alto") });
                tipos.add(c.optString("tipo", "texto"));
                etiquetas.add(c.has("etiqueta") ? c.getString("etiqueta") : null);
            }
        } catch (JSONException e) {
            call.reject("cajas_invalidas");
            return;
        }
        JSObject zona = call.getObject("zona");
        List<MarcasEscaner.Flecha> flechas = new ArrayList<>();
        JSArray conFlechas = call.getArray("flechas");
        for (int i = 0; conFlechas != null && i < conFlechas.length(); i++) {
            JSONObject f = conFlechas.optJSONObject(i);
            String etiqueta = f != null ? f.optString("etiqueta", "") : "";
            if (!etiqueta.isEmpty()) flechas.add(new MarcasEscaner.Flecha(f.optString("sentido", "arriba"), f.optString("tipo", "falta"), etiqueta));
        }
        getActivity().runOnUiThread(() -> {
            LectorCuadros lecturaAhora = lectura;
            Matrix aSensor = lecturaAhora != null ? lecturaAhora.derechoASensor() : null;
            Matrix sensorAVista = vista != null ? vista.getSensorToViewTransform() : null;
            View web = getBridge().getWebView();
            if (marcas == null || aSensor == null || sensorAVista == null || web == null || web.getWidth() <= 0 || web.getHeight() <= 0) {
                call.resolve();
                return;
            }
            Matrix aVista = new Matrix(aSensor);
            aVista.postConcat(sensorAVista);
            List<MarcasEscaner.Marca> nuevas = new ArrayList<>();
            for (int i = 0; i < rects.size(); i++) {
                float[] r = rects.get(i);
                RectF caja = new RectF(r[0], r[1], r[2], r[3]);
                aVista.mapRect(caja);
                nuevas.add(new MarcasEscaner.Marca(caja, tipos.get(i), etiquetas.get(i)));
            }
            // La vista previa, las marcas y la WebView comparten el padre: sus coordenadas son
            // las del padre, y la WebView puede no llenarlo (los bordes del sistema).
            float wx = web.getLeft();
            float wy = web.getTop();
            float ww = web.getWidth();
            float wh = web.getHeight();
            RectF zonaEnVista = null;
            if (zona != null) {
                float zx = wx + (float) zona.optDouble("x", 0) * ww;
                float zy = wy + (float) zona.optDouble("y", 0) * wh;
                zonaEnVista = new RectF(zx, zy, zx + (float) zona.optDouble("ancho", 1) * ww, zy + (float) zona.optDouble("alto", 1) * wh);
            }
            marcas.mostrar(nuevas, zonaEnVista, flechas);
            RectF cuadro = new RectF(0, 0, lecturaAhora.ancho(), lecturaAhora.alto());
            aVista.mapRect(cuadro);
            JSObject pantalla = new JSObject();
            pantalla.put("x", (cuadro.left - wx) / ww);
            pantalla.put("y", (cuadro.top - wy) / wh);
            pantalla.put("ancho", cuadro.width() / ww);
            pantalla.put("alto", cuadro.height() / wh);
            JSObject respuesta = new JSObject();
            respuesta.put("pantalla", pantalla);
            call.resolve(respuesta);
        });
    }

    /** Una foto en alta, derecha y achicada a LADO_CAPTURA: la foto del paquete y,
     *  con ML Kit sobre ella, los códigos y el texto. Se devuelve todo junto.
     *
     *  El visor de «Cargar la guía» (spec 034) la pide con `leer: false` (la guía se lee
     *  después, con «Leer direcciones») y con `recorte`: el recuadro de la pantalla en
     *  fracciones 0–1, para que la foto sea lo que se veía en él. */
    @PluginMethod
    public void capturar(PluginCall call) {
        LectorCuadros lecturaAhora = lectura;
        if (fotoDelCuadro && lecturaAhora != null) {
            lecturaAhora.pedirFoto(new LectorCuadros.AlFoto() {
                @Override
                public void lista(byte[] jpeg, JSArray codigos, String texto) {
                    JSObject respuesta = new JSObject();
                    respuesta.put("imagen", Base64.encodeToString(jpeg, Base64.NO_WRAP));
                    respuesta.put("codigos", codigos);
                    respuesta.put("texto", texto);
                    call.resolve(respuesta);
                }

                @Override
                public void fallo(String motivo) {
                    call.reject(motivo);
                }
            });
            return;
        }
        ImageCapture ahora = captura;
        ExecutorService enHilo = hilo;
        if (ahora == null || enHilo == null) {
            call.reject("sin_captura");
            return;
        }
        boolean leer = !Boolean.FALSE.equals(call.getBoolean("leer", true));
        JSObject recorte = call.getObject("recorte");
        ahora.takePicture(enHilo, new ImageCapture.OnImageCapturedCallback() {
            @Override
            public void onCaptureSuccess(ImageProxy imagen) {
                Bitmap foto;
                try {
                    ByteBuffer datos = imagen.getPlanes()[0].getBuffer();
                    byte[] jpeg = new byte[datos.remaining()];
                    datos.get(jpeg);
                    int giro = imagen.getImageInfo().getRotationDegrees();
                    Bitmap entera = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length);
                    foto = derecha(entera, giro, zona(entera, imagen.getCropRect(), giro, recorte));
                } catch (RuntimeException e) {
                    call.reject("captura_ilegible");
                    return;
                } finally {
                    imagen.close();
                }
                leerCaptura(foto, call, leer);
            }

            @Override
            public void onError(ImageCaptureException e) {
                call.reject("captura_fallida");
            }
        });
    }

    /** La parte de la foto (sin girar) que se devuelve: lo que la cámara dice que calza con
     *  la vista previa (`visible`; la foto entera si no hay visor) y, dentro de eso, el
     *  `recorte` que pide la web en fracciones de la pantalla ya derecha. La foto viene
     *  como la da el sensor, así que el recorte se gira al revés que la foto. */
    private static Rect zona(Bitmap foto, Rect visible, int giro, JSObject recorte) {
        Rect v = new Rect(0, 0, foto.getWidth(), foto.getHeight());
        if (visible != null && !visible.isEmpty() && v.contains(visible)) v = visible;
        if (recorte == null) return v;
        double x = fraccion(recorte, "x", 0), y = fraccion(recorte, "y", 0);
        double ancho = Math.min(fraccion(recorte, "ancho", 1), 1 - x), alto = Math.min(fraccion(recorte, "alto", 1), 1 - y);
        if (ancho <= 0 || alto <= 0) return v;
        // (izquierda, arriba, ancho, alto) del recorte en la foto sin girar, en fracciones.
        double[] f;
        switch (((giro % 360) + 360) % 360) {
            case 90:
                f = new double[] { y, 1 - x - ancho, alto, ancho };
                break;
            case 180:
                f = new double[] { 1 - x - ancho, 1 - y - alto, ancho, alto };
                break;
            case 270:
                f = new double[] { 1 - y - alto, x, alto, ancho };
                break;
            default:
                f = new double[] { x, y, ancho, alto };
        }
        int izquierda = v.left + (int) Math.round(f[0] * v.width());
        int arriba = v.top + (int) Math.round(f[1] * v.height());
        int w = Math.max(1, Math.min((int) Math.round(f[2] * v.width()), v.right - izquierda));
        int h = Math.max(1, Math.min((int) Math.round(f[3] * v.height()), v.bottom - arriba));
        return new Rect(izquierda, arriba, izquierda + w, arriba + h);
    }

    private static double fraccion(JSObject o, String clave, double siFalta) {
        double valor = o.optDouble(clave, siFalta);
        return Double.isNaN(valor) ? siFalta : Math.max(0, Math.min(1, valor));
    }

    /** Recorta la foto a `zona`, la gira según la cámara y la achica a LADO_CAPTURA. */
    private static Bitmap derecha(Bitmap foto, int giro, Rect zona) {
        float escala = Math.min(1f, (float) LADO_CAPTURA / Math.max(zona.width(), zona.height()));
        Matrix m = new Matrix();
        m.postScale(escala, escala);
        m.postRotate(giro);
        return Bitmap.createBitmap(foto, zona.left, zona.top, zona.width(), zona.height(), m, true);
    }

    private void leerCaptura(Bitmap foto, PluginCall call, boolean leer) {
        if (!leer) {
            call.resolve(respuestaDeCaptura(foto, new JSArray(), ""));
            return;
        }
        BarcodeScanner codigosAhora = codigos;
        TextRecognizer lectorAhora = lector;
        if (codigosAhora == null || lectorAhora == null) {
            call.reject("sin_camara");
            return;
        }
        InputImage entrada = InputImage.fromBitmap(foto, 0);
        Task<List<Barcode>> conCodigos = codigosAhora.process(entrada);
        Task<Text> conTexto = lectorAhora.process(entrada);
        Tasks.whenAllComplete(conCodigos, conTexto).addOnCompleteListener(listo -> {
            JSArray valores = new JSArray();
            if (conCodigos.isSuccessful()) {
                for (Barcode codigo : conCodigos.getResult()) {
                    if (codigo.getRawValue() != null) valores.put(codigo.getRawValue());
                }
            }
            call.resolve(respuestaDeCaptura(foto, valores, conTexto.isSuccessful() ? conTexto.getResult().getText() : ""));
        });
    }

    private static JSObject respuestaDeCaptura(Bitmap foto, JSArray codigos, String texto) {
        ByteArrayOutputStream salida = new ByteArrayOutputStream();
        foto.compress(Bitmap.CompressFormat.JPEG, 85, salida);
        JSObject respuesta = new JSObject();
        respuesta.put("imagen", Base64.encodeToString(salida.toByteArray(), Base64.NO_WRAP));
        respuesta.put("codigos", codigos);
        respuesta.put("texto", texto);
        return respuesta;
    }

    /** En el hilo de la pantalla. Con `captura: false` (la nómina) no se abre la foto en
     *  alta: con las tres salidas, el V2430 baja los cuadros de análisis a 720×960
     *  (medido 2026-11-11, pide 1920×1080), poco para la letra chica de la nómina.
     *  Sin ella se piden cuadros 16:9. Por defecto, como siempre (la etiqueta, 028). */
    @OptIn(markerClass = ExperimentalCamera2Interop.class)
    private void arrancar(PluginCall call) {
        apagar();
        // Fotos del dueño (2026-11-25): la foto del paquete, del cuadro; sin la foto en alta, los
        // cuadros salen 16:9 a 1920×1080, como en la nómina.
        boolean delCuadro = "cuadro".equals(call.getString("foto", ""));
        boolean conFoto = !delCuadro && !Boolean.FALSE.equals(call.getBoolean("captura", true));
        // La nómina no trae códigos de barras: al barrerla no se buscan (spec 034).
        boolean leerCodigos = !Boolean.FALSE.equals(call.getBoolean("codigos", true));
        // Spec 036: cuántos cuadros se leen a la vez (1 o 2; Diagnóstico, para medirlo).
        Integer pedidos = call.getInt("enVuelo", 1);
        int enVuelo = pedidos != null && pedidos >= 2 ? 2 : 1;
        // El visor de «Cargar la guía» (spec 034): la vista previa y la foto en alta, sin
        // leer cada cuadro. No manda el evento "cuadro".
        boolean visor = Boolean.TRUE.equals(call.getBoolean("visor", false));
        // "corta": nunca más de 1/30 s por cuadro; "cortaOscura": además un punto menos
        // de exposición. El celular y la boleta se mueven, y con poca luz la cámara
        // alarga la exposición y el texto sale movido (spec 034).
        String exposicion = call.getString("exposicion", "auto");
        boolean corta = "corta".equals(exposicion) || "cortaOscura".equals(exposicion);
        // El enfoque de la nómina (ensayo 2026-12-03): "video" (por defecto: el más parejo con
        // pantallas y movimiento), "fijo", "continuo" o "tocar".
        String modoEnfoque = call.getString("enfoque", "video");
        // El código de Starken es Code 128 (y algunos impresos, ITF): buscar solo esos es menos
        // trabajo por cuadro que todos los tipos (APK 1.17.0; antes, QR, EAN y los demás también).
        codigos = BarcodeScanning.getClient(new BarcodeScannerOptions.Builder()
            .setBarcodeFormats(Barcode.FORMAT_CODE_128, Barcode.FORMAT_ITF)
            .build());
        lector = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        hilo = Executors.newSingleThreadExecutor();
        LectorCuadros lecturaNueva = new LectorCuadros(getContext(), leerCodigos ? codigos : null, lector, hilo, enVuelo, evento -> notifyListeners("cuadro", evento));
        lectura = lecturaNueva;
        fotoDelCuadro = delCuadro && !visor;

        ResolutionSelector.Builder resolucion = new ResolutionSelector.Builder()
            .setResolutionStrategy(new ResolutionStrategy(RESOLUCION, ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER));
        if (!conFoto) resolucion.setAspectRatioStrategy(AspectRatioStrategy.RATIO_16_9_FALLBACK_AUTO_STRATEGY);
        ImageAnalysis.Builder conAnalisis = new ImageAnalysis.Builder()
            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
            .setResolutionSelector(resolucion.build());

        ListenableFuture<ProcessCameraProvider> futuro = ProcessCameraProvider.getInstance(getContext());
        futuro.addListener(() -> {
            try {
                proveedor = futuro.get();
                vista = new PreviewView(getActivity());
                vista.setLayoutParams(new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
                vista.setScaleType(PreviewView.ScaleType.FILL_CENTER);
                vista.setBackgroundColor(Color.BLACK);
                ViewGroup padre = (ViewGroup) getBridge().getWebView().getParent();
                padre.addView(vista, 0);
                // Las marcas, entre la vista previa y la WebView.
                marcas = new MarcasEscaner(getActivity());
                marcas.setLayoutParams(new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
                padre.addView(marcas, 1);
                getBridge().getWebView().setBackgroundColor(Color.TRANSPARENT);

                Preview.Builder conPrevia = new Preview.Builder();
                // El estado del autoenfoque de cada cuadro, para que «fijo» congele solo ya enfocado.
                estadoAf = -1;
                new Camera2Interop.Extender<>(conPrevia).setSessionCaptureCallback(new CameraCaptureSession.CaptureCallback() {
                    @Override
                    public void onCaptureCompleted(CameraCaptureSession sesion, CaptureRequest pedido, TotalCaptureResult resultado) {
                        Integer estado = resultado.get(CaptureResult.CONTROL_AF_STATE);
                        if (estado != null) estadoAf = estado;
                        Float distancia = resultado.get(CaptureResult.LENS_FOCUS_DISTANCE);
                        Integer modo = resultado.get(CaptureResult.CONTROL_AF_MODE);
                        // Mientras busca (no con el lente ya fijado a mano): la última distancia del continuo.
                        if (distancia != null && modo != null && modo != CaptureResult.CONTROL_AF_MODE_OFF) distanciaFoco = distancia;
                    }
                });
                Range<Integer> cuadros = corta ? cuadrosFijos(proveedor) : null;
                if (cuadros != null) {
                    new Camera2Interop.Extender<>(conPrevia).setCaptureRequestOption(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, cuadros);
                    new Camera2Interop.Extender<>(conAnalisis).setCaptureRequestOption(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, cuadros);
                }
                ImageAnalysis analisis = conAnalisis.build();
                analisis.setAnalyzer(hilo, lecturaNueva::analizar);
                Preview previa = conPrevia.build();
                previa.setSurfaceProvider(vista.getSurfaceProvider());
                ImageCapture conCaptura = new ImageCapture.Builder().setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY).build();
                if (visor) {
                    // Con la ventana de la pantalla, la foto trae el recorte (cropRect) que
                    // calza con lo que muestra la vista previa, que llena la pantalla.
                    UseCaseGroup.Builder grupo = new UseCaseGroup.Builder().addUseCase(previa).addUseCase(conCaptura);
                    if (padre.getWidth() > 0 && padre.getHeight() > 0) {
                        grupo.setViewPort(new ViewPort.Builder(new Rational(padre.getWidth(), padre.getHeight()), previa.getTargetRotation())
                            .setScaleType(ViewPort.FILL_CENTER)
                            .build());
                    }
                    camara = proveedor.bindToLifecycle((LifecycleOwner) getActivity(), CameraSelector.DEFAULT_BACK_CAMERA, grupo.build());
                    captura = conCaptura;
                } else if (!conFoto) {
                    camara = proveedor.bindToLifecycle((LifecycleOwner) getActivity(), CameraSelector.DEFAULT_BACK_CAMERA, previa, analisis);
                    captura = null;
                } else {
                    try {
                        camara = proveedor.bindToLifecycle((LifecycleOwner) getActivity(), CameraSelector.DEFAULT_BACK_CAMERA, previa, analisis, conCaptura);
                        captura = conCaptura;
                    } catch (IllegalArgumentException sinTres) {
                        // Un teléfono que no da las tres a la vez: sin captura, el texto sale
                        // solo de los cuadros.
                        camara = proveedor.bindToLifecycle((LifecycleOwner) getActivity(), CameraSelector.DEFAULT_BACK_CAMERA, previa, analisis);
                        captura = null;
                    }
                }
                if ("cortaOscura".equals(exposicion)) unPuntoMenos(camara);
                // Las etiquetas (con códigos y sin el visor): enfoque al centro al prender y cada vez
                // que pasa un rato sin ver un código. La nómina (sin códigos, leyendo cuadros): el
                // foco se fija al verla nítida.
                boolean nomina = !leerCodigos && !visor;
                enfoqueNomina = nomina && ("fijo".equals(modoEnfoque) || "tocar".equals(modoEnfoque)) ? modoEnfoque : "";
                // «video» y «fijo» buscan con el continuo de video: más suave y el que mejor leyó la letra
                // chica frente al monitor (2026-12-03: 5,1 renglones exactos por cuadro contra 3,2 del continuo).
                // Lo puesto con Camera2CameraControl (el continuo de video, el foco fijo) queda en la
                // cámara para el bind siguiente: CameraX reutiliza la misma. Sin limpiarlo, las
                // etiquetas heredaban el modo de la nómina, o el foco clavado (revisión 2026-12-03).
                if (nomina && ("video".equals(modoEnfoque) || "fijo".equals(modoEnfoque))) enfoqueContinuo(CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_VIDEO);
                else limpiarEnfoque();
                fijado = false;
                mejorReciente = 0;
                proximoEnfoque = 0;
                esperaEnfoque = CADA_ENFOQUE_MS;
                if (leerCodigos && !visor) {
                    vista.post(() -> enfocarCentro(true));
                    enfoque.postDelayed(reenfocar, CADA_ENFOQUE_MS);
                } else if (!enfoqueNomina.isEmpty()) {
                    enfoque.postDelayed(reenfocar, CADA_NOMINA_MS);
                }
                JSObject respuesta = new JSObject();
                respuesta.put("linterna", camara.getCameraInfo().hasFlashUnit());
                respuesta.put("enfoque", nomina ? modoEnfoque : "etiqueta");
                respuesta.put("captura", captura != null || fotoDelCuadro);
                // APK 1.13.0 (fotos del dueño, 2026-11-25): la foto sale del cuadro y el texto se
                // puede leer girado.
                respuesta.put("fotoDelCuadro", fotoDelCuadro);
                respuesta.put("giro", true);
                // Lo que de verdad quedó puesto, para Diagnóstico: los cuadros por segundo fijos.
                respuesta.put("cuadrosFijos", cuadros != null ? cuadros.getUpper() : 0);
                respuesta.put("visor", visor);
                // Spec 036: esta APK dibuja las flechas y lee de a `enVuelo` cuadros.
                respuesta.put("flechas", true);
                respuesta.put("enVuelo", lecturaNueva.enVuelo());
                // APK 1.17.0: códigos con su caja y enfoque dirigido.
                respuesta.put("cajas", true);
                call.resolve(respuesta);
            } catch (Exception e) {
                apagar();
                call.reject("sin_camara");
            }
        }, ContextCompat.getMainExecutor(getContext()));
    }

    /** El rango fijo de cuadros por segundo más alto que da la cámara de atrás, hasta 30:
     *  con él la exposición automática no puede alargar un cuadro más de 1/30 s. Null si
     *  la cámara no dice sus rangos o no tiene ninguno fijo. */
    @OptIn(markerClass = ExperimentalCamera2Interop.class)
    private static Range<Integer> cuadrosFijos(ProcessCameraProvider proveedor) {
        try {
            List<CameraInfo> atras = CameraSelector.DEFAULT_BACK_CAMERA.filter(proveedor.getAvailableCameraInfos());
            if (atras.isEmpty()) return null;
            Range<Integer>[] rangos = Camera2CameraInfo.from(atras.get(0))
                .getCameraCharacteristic(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES);
            Range<Integer> mejor = null;
            for (Range<Integer> r : rangos != null ? rangos : new Range[0]) {
                if (!r.getLower().equals(r.getUpper()) || r.getUpper() > 30) continue;
                if (mejor == null || r.getUpper() > mejor.getUpper()) mejor = r;
            }
            return mejor;
        } catch (RuntimeException e) {
            return null;
        }
    }

    /** Baja la exposición un punto (1 EV), si la cámara lo permite: tiempos más cortos. */
    private static void unPuntoMenos(Camera camara) {
        ExposureState estado = camara.getCameraInfo().getExposureState();
        if (!estado.isExposureCompensationSupported()) return;
        Rational paso = estado.getExposureCompensationStep();
        if (paso.floatValue() <= 0) return;
        int indice = Math.max(estado.getExposureCompensationRange().getLower(), -Math.round(1f / paso.floatValue()));
        camara.getCameraControl().setExposureCompensationIndex(indice);
    }

    /** Enfoque al centro de la vista (donde va el recuadro). La etiqueta (`momento`): con la
     *  exposición, por un momento, y después vuelve el autoenfoque continuo. La nómina: solo el
     *  foco, y queda fijo hasta soltarlo. En el hilo de la pantalla. */
    private void enfocarCentro(boolean momento) {
        if (camara == null || vista == null || vista.getWidth() == 0 || vista.getHeight() == 0) return;
        try {
            // El centro del recuadro que mandó la web (`enfocar`), dentro de la vista; si no, su centro.
            float[] p = puntoEnfoque;
            boolean dentro = p != null && p[0] >= 0 && p[1] >= 0 && p[0] <= vista.getWidth() && p[1] <= vista.getHeight();
            MeteringPoint punto = vista.getMeteringPointFactory().createPoint(dentro ? p[0] : vista.getWidth() / 2f, dentro ? p[1] : vista.getHeight() / 2f);
            FocusMeteringAction.Builder accion = momento
                ? new FocusMeteringAction.Builder(punto, FocusMeteringAction.FLAG_AF | FocusMeteringAction.FLAG_AE)
                    .setAutoCancelDuration(2, TimeUnit.SECONDS)
                : new FocusMeteringAction.Builder(punto, FocusMeteringAction.FLAG_AF).disableAutoCancel();
            camara.getCameraControl().startFocusAndMetering(accion.build());
        } catch (RuntimeException sinEnfoque) {
            // Una cámara sin enfoque dirigido sigue con el continuo.
        }
    }

    /** "fijo": el lente se queda a la distancia a la que lo dejó el continuo (enfoque manual a esa
     *  distancia), o vuelve el continuo de video. Va por Camera2CameraControl: sus valores mandan
     *  sobre los de CameraX. Sin la distancia, el modo AUTO (no debería pasar). */
    @OptIn(markerClass = ExperimentalCamera2Interop.class)
    private void congelarFoco(boolean fijo) {
        Float distancia = distanciaFoco;
        if (!fijo || distancia == null || camara == null) {
            enfoqueContinuo(fijo ? CaptureRequest.CONTROL_AF_MODE_AUTO : CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_VIDEO);
            return;
        }
        try {
            Camera2CameraControl.from(camara.getCameraControl()).setCaptureRequestOptions(new CaptureRequestOptions.Builder()
                .setCaptureRequestOption(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_OFF)
                .setCaptureRequestOption(CaptureRequest.LENS_FOCUS_DISTANCE, distancia)
                .build());
        } catch (RuntimeException sinControl) {
            // Sin el control de Camera2 sigue el continuo.
        }
    }

    /** El modo de autoenfoque para los cuadros que siguen (CONTINUOUS_VIDEO, AUTO…). */
    @OptIn(markerClass = ExperimentalCamera2Interop.class)
    private void enfoqueContinuo(int modo) {
        if (camara == null) return;
        try {
            Camera2CameraControl.from(camara.getCameraControl()).setCaptureRequestOptions(
                new CaptureRequestOptions.Builder().setCaptureRequestOption(CaptureRequest.CONTROL_AF_MODE, modo).build());
        } catch (RuntimeException sinControl) {
            // Sin el control de Camera2 sigue el continuo.
        }
    }

    /** Sin nada de Camera2CameraControl: el autoenfoque de CameraX, como antes de la nómina. */
    @OptIn(markerClass = ExperimentalCamera2Interop.class)
    private void limpiarEnfoque() {
        if (camara == null) return;
        try {
            Camera2CameraControl.from(camara.getCameraControl()).clearCaptureRequestOptions();
        } catch (RuntimeException sinControl) {
            // Sin el control de Camera2 no se puso nada.
        }
    }

    /** Suelta el foco fijo de la nómina: vuelve el autoenfoque continuo. */
    private void soltarEnfoque() {
        if (camara == null) return;
        try {
            camara.getCameraControl().cancelFocusAndMetering();
        } catch (RuntimeException sinEnfoque) {
            // Sin enfoque dirigido no había nada fijo.
        }
    }

    /** En el hilo de la pantalla. Deja la WebView como estaba. */
    private void apagar() {
        enfoque.removeCallbacks(reenfocar);
        puntoEnfoque = null;
        fotoDelCuadro = false;
        if (proveedor != null) proveedor.unbindAll();
        proveedor = null;
        camara = null;
        captura = null;
        if (vista != null && vista.getParent() != null) ((ViewGroup) vista.getParent()).removeView(vista);
        vista = null;
        if (marcas != null && marcas.getParent() != null) ((ViewGroup) marcas.getParent()).removeView(marcas);
        marcas = null;
        if (lectura != null) lectura.cerrar();
        lectura = null;
        if (getBridge() != null && getBridge().getWebView() != null) getBridge().getWebView().setBackgroundColor(Color.WHITE);
        if (codigos != null) codigos.close();
        if (lector != null) lector.close();
        codigos = null;
        lector = null;
        if (hilo != null) hilo.shutdown();
        hilo = null;
    }
}
