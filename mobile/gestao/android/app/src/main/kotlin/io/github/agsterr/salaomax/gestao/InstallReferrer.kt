package io.github.agsterr.salaomax.gestao

import android.content.Context
import com.android.installreferrer.api.InstallReferrerClient
import com.android.installreferrer.api.InstallReferrerStateListener
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

/**
 * Lê o "referrer" com que o app foi instalado pela Google Play
 * (link play.google.com/...&referrer=ref%3DCODIGO do painel do representante).
 * Devolve o texto cru (ex.: "ref=ABC123") ou null quando não veio da Play ou não há referrer.
 */
object InstallReferrer {
    fun register(context: Context, engine: FlutterEngine) {
        MethodChannel(engine.dartExecutor.binaryMessenger, "salaomax/install_referrer").setMethodCallHandler { call, result ->
            if (call.method != "get") {
                result.notImplemented()
                return@setMethodCallHandler
            }
            val client = try {
                InstallReferrerClient.newBuilder(context.applicationContext).build()
            } catch (e: Throwable) {
                result.success(null)
                return@setMethodCallHandler
            }
            var answered = false
            fun answer(value: String?) {
                if (answered) return
                answered = true
                result.success(value)
                try { client.endConnection() } catch (e: Throwable) {}
            }
            try {
                client.startConnection(object : InstallReferrerStateListener {
                    override fun onInstallReferrerSetupFinished(code: Int) {
                        val value = if (code == InstallReferrerClient.InstallReferrerResponse.OK) {
                            try { client.installReferrer.installReferrer } catch (e: Throwable) { null }
                        } else null
                        answer(value)
                    }

                    override fun onInstallReferrerServiceDisconnected() = answer(null)
                })
            } catch (e: Throwable) {
                answer(null)
            }
        }
    }
}
