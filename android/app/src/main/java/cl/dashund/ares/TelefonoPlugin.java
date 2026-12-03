package cl.dashund.ares;

import android.Manifest;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.net.Uri;
import android.telecom.TelecomManager;
import android.util.Base64;
import android.view.WindowManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import java.util.regex.Pattern;

/**
 * Teléfono del conductor (spec 015): llamar directo, mantener la pantalla encendida y
 * leer el texto de una foto (ML Kit, en el teléfono; spec 005). Ya no lee el registro
 * de llamadas: saber si contestó no ayuda a repartir (el dueño, 2026-11-06, spec 020).
 * Contrato: specs/015-app-android/contracts/nativo.md.
 */
@CapacitorPlugin(
    name = "Telefono",
    permissions = {
        @Permission(alias = "llamadas", strings = { Manifest.permission.CALL_PHONE }),
        // Solo para el diagnóstico: el WebView no trae navigator.permissions. La
        // ubicación la pide el WebView al usarla.
        @Permission(alias = "ubicacion", strings = { Manifest.permission.ACCESS_FINE_LOCATION })
    }
)
public class TelefonoPlugin extends Plugin {

    /** Si ARES se veía al tocar «Llamar»: se mira ANTES del diálogo del permiso, que en
     *  algunos teléfonos tapa a ARES entero. */
    private boolean desdeAres = false;

    @PluginMethod
    public void llamar(PluginCall call) {
        if (call.getString("numero", "").isEmpty()) {
            call.reject("numero_vacio");
            return;
        }
        // Llamando desde ARES, ARES vuelve adelante y la llamada queda de fondo (dueño,
        // 2026-11-09). Desde la burbuja ARES está atrás: vuelve Google Maps (BurbujaServicio).
        // «Desde ARES» es que ARES se ve, no que tenga el foco: justo después de aceptar el
        // permiso el foco aún no vuelve y la llamada quedaba adelante (V2430, 2026-11-27).
        desdeAres = MainActivity.visible;
        if (getPermissionState("llamadas") != PermissionState.GRANTED) {
            requestPermissionForAlias("llamadas", call, "trasPermisoLlamar");
            return;
        }
        hacerLlamada(call);
    }

    @PermissionCallback
    private void trasPermisoLlamar(PluginCall call) {
        if (getPermissionState("llamadas") != PermissionState.GRANTED) {
            call.reject("permiso_denegado");
            return;
        }
        hacerLlamada(call);
    }

    private void hacerLlamada(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_CALL, Uri.parse("tel:" + Uri.encode(call.getString("numero"))));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        // En altavoz desde que empieza a marcar, si el conductor lo dejó activado en
        // Menú → Accesibilidad (dueño, 2026-11-14): va manejando.
        if (Boolean.TRUE.equals(call.getBoolean("altavoz", false))) {
            intent.putExtra(TelecomManager.EXTRA_START_CALL_WITH_SPEAKERPHONE, true);
        }
        try {
            getContext().startActivity(intent);
            if (desdeAres) TrasLlamar.alFrente(getContext(), TrasLlamar.ares(getContext()), () -> MainActivity.adelante);
            call.resolve();
        } catch (Exception e) {
            call.reject("sin_soporte");
        }
    }

    @PluginMethod
    public void pantallaEncendida(PluginCall call) {
        boolean encendida = Boolean.TRUE.equals(call.getBoolean("encendida", false));
        getActivity().runOnUiThread(() -> {
            if (encendida) {
                getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
            call.resolve();
        });
    }

    /**
     * El texto de una foto (guía o etiqueta), leído en el teléfono con el modelo
     * latino de ML Kit que viaja dentro de la APK: sin red, sin costo y sin que la
     * foto salga del teléfono. Recibe el JPEG en base64 y devuelve el texto en
     * orden de lectura, un renglón por línea.
     */
    @PluginMethod
    public void leerTexto(PluginCall call) {
        String base64 = call.getString("imagen");
        if (base64 == null || base64.isEmpty()) {
            call.reject("Falta la imagen.");
            return;
        }
        Bitmap foto;
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            foto = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        } catch (IllegalArgumentException e) {
            foto = null;
        }
        if (foto == null) {
            call.reject("La imagen no se pudo abrir.");
            return;
        }
        // APK 1.17.0 (dueño, 2026-12-01): la etiqueta (`girar`) se prueba también al revés y de costado
        // si derecha no trae ninguna palabra de etiqueta; y cada renglón viaja con su caja, para
        // leerla en el orden de sus columnas (posicion.ts). La guía sigue igual: solo el texto.
        boolean girar = Boolean.TRUE.equals(call.getBoolean("girar", false));
        TextRecognizer lector = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        leerGirando(call, lector, foto, girar ? GIROS : new int[] {0}, 0, null, 0);
    }

    /** En qué orden se prueba el giro de la etiqueta: al revés es lo más común. */
    private static final int[] GIROS = {0, 180, 90, 270};
    /** Lo que se lee en toda etiqueta derecha: sin ninguna de estas, el texto salió girado. */
    private static final Pattern ANCLA = Pattern.compile("DEST|TEL|FONO|PAGAR|CONTADO|BULTO|DIREC|DOMICILIO|STARKEN|ARICA", Pattern.CASE_INSENSITIVE);

    /** Lee la foto con el giro `giros[i]`; se queda con el primero que trae un ancla o, si
     *  ninguno, con el que más texto dio. Ningún dato de la foto se escribe en el log. */
    private void leerGirando(PluginCall call, TextRecognizer lector, Bitmap foto, int[] giros, int i, Text mejor, int giroMejor) {
        lector
            .process(InputImage.fromBitmap(foto, giros[i]))
            .addOnSuccessListener(texto -> {
                boolean conAncla = ANCLA.matcher(texto.getText()).find();
                boolean masTexto = mejor == null || texto.getText().length() > mejor.getText().length();
                Text elegido = conAncla || masTexto ? texto : mejor;
                int giroElegido = conAncla || masTexto ? giros[i] : giroMejor;
                if (conAncla || i + 1 >= giros.length) {
                    responder(call, elegido, giroElegido);
                    lector.close();
                } else {
                    leerGirando(call, lector, foto, giros, i + 1, elegido, giroElegido);
                }
            })
            .addOnFailureListener(e -> {
                if (mejor != null) responder(call, mejor, giroMejor);
                else call.reject("No se pudo leer el texto.");
                lector.close();
            });
    }

    private static void responder(PluginCall call, Text texto, int giro) {
        JSObject respuesta = new JSObject();
        respuesta.put("texto", texto.getText());
        respuesta.put("giro", giro);
        JSArray renglones = new JSArray();
        for (Text.TextBlock bloque : texto.getTextBlocks()) {
            for (Text.Line linea : bloque.getLines()) {
                Rect caja = linea.getBoundingBox();
                JSObject renglon = new JSObject();
                renglon.put("texto", linea.getText());
                renglon.put("x", caja != null ? caja.left : 0);
                renglon.put("y", caja != null ? caja.top : 0);
                renglon.put("ancho", caja != null ? caja.width() : 0);
                renglon.put("alto", caja != null ? caja.height() : 0);
                // La confianza de cada dígito de los números largos (OF, teléfono), como en el escáner en
                // vivo: un teléfono con un dígito dudoso no se toma de la foto (APK 1.17.0, 2026-12-02).
                JSArray numeros = LectorCuadros.numerosLargos(linea);
                if (numeros.length() > 0) renglon.put("numeros", numeros);
                renglones.put(renglon);
            }
        }
        respuesta.put("renglones", renglones);
        call.resolve(respuesta);
    }
}
