package cl.dashund.ares;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * El narrador (dueño, 2026-12-02; APK 1.18.0): al cerrar una parada dice «{dirección} para
 * {nombre}» de la que sigue, para tener la dirección en mente. No es navegación: la guía de ARES sigue sin voz
 * (spec 047). La voz del navegador no existe en la WebView de Android, por eso va aquí.
 *
 * Solo voces en español INSTALADAS en el teléfono: una voz «por internet» mandaría la dirección y
 * el nombre afuera, y lo que identifica al destinatario no sale del teléfono (AGENTS.md). Sin una
 * voz así, no habla. Mientras habla, la música baja (foco de audio «con atenuación»).
 * Lo usa la web solo a través de src/lib/nativo/narrador.ts.
 */
@CapacitorPlugin(name = "Narrador")
public class NarradorPlugin extends Plugin implements TextToSpeech.OnInitListener {

    private TextToSpeech voz;
    /** null = todavía iniciando; después, si el motor quedó listo. */
    private Boolean listo = null;
    private final List<PluginCall> esperando = new ArrayList<>();
    private AudioFocusRequest foco;

    /** El motor de Google: sus voces «-local» son las instaladas; las demás pueden ir por la red. */
    private static final String MOTOR_GOOGLE = "com.google.android.tts";

    @Override
    public void load() {
        crearMotor();
    }

    private void crearMotor() {
        voz = new TextToSpeech(getContext(), this);
        voz.setAudioAttributes(atributos());
        voz.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) {}
            @Override public void onDone(String id) { soltarFoco(); }
            @Override public void onError(String id) { soltarFoco(); }
        });
    }

    @Override
    public void onInit(int estado) {
        boolean ok = estado == TextToSpeech.SUCCESS;
        List<PluginCall> pendientes;
        synchronized (esperando) {
            listo = ok;
            pendientes = new ArrayList<>(esperando);
            esperando.clear();
        }
        for (PluginCall call : pendientes) {
            if (ok) {
                atender(call);
            } else if ("voces".equals(call.getMethodName())) {
                // Sin motor no hay voces; la próxima llamada lo vuelve a armar (sin ciclo aquí).
                JSObject r = new JSObject();
                r.put("voces", new JSArray());
                call.resolve(r);
            } else {
                call.reject("sin_motor");
            }
        }
    }

    /** Las llamadas que llegan antes de que el motor termine de iniciar esperan su turno. Si el
     *  motor no partió (lo cerró Android con ARES atrás, se actualizaba), se arma de nuevo: sin
     *  esto el narrador quedaba mudo hasta reabrir la app (revisión 2026-12-02). */
    private boolean esperarMotor(PluginCall call) {
        synchronized (esperando) {
            if (Boolean.TRUE.equals(listo)) return false;
            esperando.add(call);
            if (Boolean.FALSE.equals(listo)) {
                listo = null;
                if (voz != null) voz.shutdown();
                crearMotor();
            }
            return true;
        }
    }

    private void atender(PluginCall call) {
        if ("voces".equals(call.getMethodName())) voces(call);
        else if ("decir".equals(call.getMethodName())) decir(call);
        else call.resolve();
    }

    /** Las voces en español instaladas, la preferida primero (latinoamericana, después España). */
    @PluginMethod
    public void voces(PluginCall call) {
        if (esperarMotor(call)) return;
        JSArray lista = new JSArray();
        for (Voice v : vocesInstaladas()) {
            JSObject o = new JSObject();
            o.put("id", v.getName());
            o.put("idioma", v.getLocale().toLanguageTag());
            lista.put(o);
        }
        JSObject r = new JSObject();
        r.put("voces", lista);
        call.resolve(r);
    }

    @PluginMethod
    public void decir(PluginCall call) {
        if (esperarMotor(call)) return;
        String texto = call.getString("texto", "");
        if (!Boolean.TRUE.equals(listo) || texto.isEmpty()) {
            call.reject("sin_motor");
            return;
        }
        // En una llamada no habla: la escucharía el destinatario (en altavoz, por el micrófono) y
        // taparía la conversación (revisión 2026-12-02; TrasLlamar mira lo mismo).
        if (enLlamada()) {
            call.reject("en_llamada");
            return;
        }
        Voice elegida = elegir(call.getString("voz", null));
        if (elegida == null) {
            call.reject("sin_voz");
            return;
        }
        voz.setVoice(elegida);
        Double velocidad = call.getDouble("velocidad", 1.0);
        voz.setSpeechRate(velocidad == null ? 1f : velocidad.floatValue());
        pedirFoco();
        // Que el motor no la arme por la red aunque la voz lo permita.
        Bundle opciones = new Bundle();
        opciones.putString(TextToSpeech.Engine.KEY_FEATURE_EMBEDDED_SYNTHESIS, "true");
        if (voz.speak(texto, TextToSpeech.QUEUE_FLUSH, opciones, "ares-narrador") != TextToSpeech.SUCCESS) {
            soltarFoco();
            call.reject("no_hablo");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void callar(PluginCall call) {
        if (voz != null) voz.stop();
        soltarFoco();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (voz != null) voz.shutdown();
        soltarFoco();
    }

    /** La voz pedida si sigue instalada; si no, la primera de la lista. */
    private Voice elegir(String id) {
        List<Voice> instaladas = vocesInstaladas();
        if (id != null) {
            for (Voice v : instaladas) if (v.getName().equals(id)) return v;
        }
        return instaladas.isEmpty() ? null : instaladas.get(0);
    }

    private List<Voice> vocesInstaladas() {
        List<Voice> lista = new ArrayList<>();
        Set<Voice> todas;
        try {
            todas = voz.getVoices();
        } catch (RuntimeException e) {
            return lista;
        }
        if (todas == null) return lista;
        boolean google = MOTOR_GOOGLE.equals(voz.getDefaultEngine());
        for (Voice v : todas) {
            if (!esEspanol(v.getLocale())) continue;
            if (v.isNetworkConnectionRequired()) continue;
            Set<String> rasgos = v.getFeatures();
            if (rasgos != null && rasgos.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
            if (rasgos != null && rasgos.contains(TextToSpeech.Engine.KEY_FEATURE_NETWORK_SYNTHESIS)) continue;
            // La genérica de Google («es-US-language») no dice cuál usa por dentro: solo las «-local».
            if (google && !v.getName().toLowerCase(Locale.ROOT).endsWith("-local")) continue;
            lista.add(v);
        }
        lista.sort((a, b) -> {
            int r = Integer.compare(orden(a.getLocale()), orden(b.getLocale()));
            return r != 0 ? r : a.getName().compareToIgnoreCase(b.getName());
        });
        return lista;
    }

    private static boolean esEspanol(Locale l) {
        try {
            return "spa".equals(l.getISO3Language());
        } catch (RuntimeException e) {
            return "es".equals(l.getLanguage());
        }
    }

    /** Chile si viniera, después el español de América (EE. UU. = latinoamericano en Google), España al final. */
    private static int orden(Locale l) {
        String pais = l.getCountry();
        if ("CL".equals(pais)) return 0;
        if ("US".equals(pais) || "419".equals(pais) || "MX".equals(pais)) return 1;
        if ("ES".equals(pais)) return 3;
        return 2;
    }

    private boolean enLlamada() {
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (audio == null) return false;
        int modo = audio.getMode();
        return modo == AudioManager.MODE_IN_CALL || modo == AudioManager.MODE_IN_COMMUNICATION;
    }

    private static AudioAttributes atributos() {
        return new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build();
    }

    private synchronized void pedirFoco() {
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (audio == null) return;
        foco = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
            .setAudioAttributes(atributos())
            .build();
        audio.requestAudioFocus(foco);
    }

    private synchronized void soltarFoco() {
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (audio == null || foco == null) return;
        audio.abandonAudioFocusRequest(foco);
        foco = null;
    }
}
