import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// Assinatura de release: crie android/key.properties (NÃO versionado) — veja mobile/README.md.
val keystoreProperties = Properties().apply {
    val file = rootProject.file("key.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}

android {
    namespace = "io.github.agsterr.salaomax.gestao"
    // Google Play exige targetSdk recente (36 = Android 16).
    compileSdk = 36
    ndkVersion = flutter.ndkVersion

    compileOptions {
        // flutter_local_notifications (lembretes agendados) usa APIs de data do Java 8+
        isCoreLibraryDesugaringEnabled = true
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        applicationId = "io.github.agsterr.salaomax.gestao"
        minSdk = 24
        targetSdk = 36
        // versionCode/versionName vêm do pubspec.yaml (version: 1.0.0+1).
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    // Canais de distribuição (mesmo applicationId):
    //  - play: Google Play. Sem REQUEST_INSTALL_PACKAGES nem auto-update (a Play reprova).
    //  - direct: APK baixado do site; checa /api/app/version e instala a versão nova.
    // Combine com --dart-define=DISTRIBUTION=play|direct (veja mobile/README.md).
    flavorDimensions += "distribution"
    productFlavors {
        create("play") {
            dimension = "distribution"
        }
        create("direct") {
            dimension = "distribution"
        }
    }

    signingConfigs {
        create("release") {
            if (keystoreProperties.isNotEmpty()) {
                keyAlias = keystoreProperties["keyAlias"] as String
                keyPassword = keystoreProperties["keyPassword"] as String
                storeFile = file(keystoreProperties["storeFile"] as String)
                storePassword = keystoreProperties["storePassword"] as String
            }
        }
    }

    buildTypes {
        release {
            // Sem key.properties cai na chave de debug só para testes locais; a Play Store rejeita esse build.
            signingConfig = if (keystoreProperties.isNotEmpty()) signingConfigs.getByName("release")
                            else signingConfigs.getByName("debug")
            isMinifyEnabled = true
            isShrinkResources = true
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}

dependencies {
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.4")
    // Código do representante no link da Play (play.google.com/...&referrer=ref%3DCODIGO).
    implementation("com.android.installreferrer:installreferrer:2.2")
}

dependencies {
    // FileProvider do instalador de atualização (só no canal direct).
    "directImplementation"("androidx.core:core:1.13.1")
}
