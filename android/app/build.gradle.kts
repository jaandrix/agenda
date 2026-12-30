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
        versionCode = 3
        versionName = "0.3.0"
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
val casosApuntar = tasks.register<Sync>("casosApuntar") {
    from(raizRepo.file("pruebas/apuntar-casos.json"))
    into(layout.buildDirectory.dir("generado/casos"))
}
android.sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generado/guiones"))
android.sourceSets["androidTest"].assets.srcDir(layout.buildDirectory.dir("generado/casos"))
tasks.named("preBuild") { dependsOn(guionesApuntar, casosApuntar) }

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
    debugImplementation(libs.compose.ui.tooling)

    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)

    androidTestImplementation(platform(libs.compose.bom))
    androidTestImplementation(libs.compose.ui.test.junit4)
    androidTestImplementation(libs.androidx.test.runner)
    androidTestImplementation(libs.androidx.test.ext.junit)
    debugImplementation(libs.compose.ui.test.manifest)
}
