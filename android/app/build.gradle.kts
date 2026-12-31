plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "es.appbitacora.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "es.appbitacora.app"
        minSdk = 26
        targetSdk = 36
        versionCode = 11
        versionName = "0.10.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    // Lo que no existe en los Android antiguos que admitimos: ni el compilador ni las pruebas unitarias lo ven.
    lint {
        checkOnly += "NewApi"
        abortOnError = true
    }
    buildFeatures {
        compose = true
    }
}

// «apuntar.» usa el mismo intérprete que la web y el iPhone: sus tres archivos se copian al compilar, nunca se duplican
// en el repo. Las pruebas del emulador llevan además el banco de frases.
val raizRepo = rootProject.layout.projectDirectory.dir("..")
val guionesApuntar = tasks.register<Sync>("guionesApuntar") {
    from(raizRepo.file("js/apuntar.js"))
    from(raizRepo.dir("ios/BitacoraApp/BitacoraNative/Features/Apuntar")) { include("apuntar-entorno.js", "apuntar-puente.js") }
    into(layout.buildDirectory.dir("generado/guiones/apuntar"))
    doLast {
        val faltan = listOf("apuntar.js", "apuntar-entorno.js", "apuntar-puente.js").filter { !destinationDir.resolve(it).exists() }
        check(faltan.isEmpty()) { "faltan guiones de apuntar: $faltan" }
    }
}
// Finanzas, igual: los archivos de la web en el orden de MotorFinanzas.swift, con su entorno y su puente.
val carpetaFinanzas = raizRepo.dir("ios/BitacoraApp/BitacoraNative/Features/Finanzas")
val archivosFinanzas = Regex("static let archivos = \\[([^\\]]+)]").find(carpetaFinanzas.file("MotorFinanzas.swift").asFile.readText())!!
    .groupValues[1].split(",").map { it.trim().trim('"') }
val guionesFinanzas = tasks.register<Sync>("guionesFinanzas") {
    from(raizRepo.dir("js")) { include(archivosFinanzas.map { "$it.js" }) }
    from(carpetaFinanzas) { include("finanzas-entorno.js", "finanzas-puente.js") }
    from(raizRepo.file("ios/BitacoraApp/BitacoraNative/Features/Objetivos/objetivos-puente.js"))
    into(layout.buildDirectory.dir("generado/guiones-finanzas/finanzas"))
    filteringCharset = "UTF-8"
    // El WebView de fábrica de Android 11 no conoce «||=».
    filter { l: String -> l.replace(Regex("\\((\\w+\\[[^\\]]+]) \\|\\|= (\\[]|\\{\\})\\)"), "(\$1 || (\$1 = \$2))") }
    val motor = file("src/main/java/es/appbitacora/app/nucleo/MotorFinanzas.kt")
    inputs.file(motor)
    val archivos = archivosFinanzas
    doLast {
        val enKotlin = Regex("val ARCHIVOS = listOf\\(([^)]+)\\)").find(motor.readText())!!.groupValues[1].split(",").map { it.trim().trim('"') }
        check(enKotlin == archivos) { "MotorFinanzas.kt no carga los mismos archivos que el iPhone: $archivos" }
        (archivos + listOf("finanzas-entorno", "finanzas-puente", "objetivos-puente")).forEach { n ->
            val f = destinationDir.resolve("$n.js")
            check(f.exists()) { "falta $n.js" }
            check(!Regex("(\\|\\||\\?\\?|&&)=").containsMatchIn(f.readText())) { "$n.js usa una asignación lógica que un WebView antiguo no entiende" }
        }
    }
}
val casosApuntar = tasks.register<Sync>("casosApuntar") {
    from(raizRepo.file("pruebas/apuntar-casos.json"))
    into(layout.buildDirectory.dir("generado/casos"))
}
android.sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generado/guiones"))
android.sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generado/guiones-finanzas"))
android.sourceSets["androidTest"].assets.srcDir(layout.buildDirectory.dir("generado/casos"))
tasks.named("preBuild") { dependsOn(guionesApuntar, guionesFinanzas, casosApuntar) }

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.ui.graphics)
    implementation(libs.compose.ui.tooling.preview)
    implementation(libs.compose.foundation)
    implementation(libs.compose.material3)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.android)
    // Leer y dibujar los QR de las entradas, sin servicios de Google.
    implementation(libs.zxing.core)
    debugImplementation(libs.compose.ui.tooling)

    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)

    androidTestImplementation(platform(libs.compose.bom))
    androidTestImplementation(libs.compose.ui.test.junit4)
    androidTestImplementation(libs.androidx.test.runner)
    androidTestImplementation(libs.androidx.test.ext.junit)
    debugImplementation(libs.compose.ui.test.manifest)
}
