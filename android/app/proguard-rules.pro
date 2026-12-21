# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# Suppress missing compile-time annotation warnings in R8 (e.g. from Tink / Guava / JSR-305)
-dontwarn javax.annotation.**
-dontwarn javax.annotation.concurrent.**
-dontwarn com.google.errorprone.annotations.**
-dontwarn org.checkerframework.**

# Suppress missing optional classes referenced by Tink KeysDownloader in R8
-dontwarn com.google.api.client.http.**
-dontwarn com.google.api.client.http.javanet.**
-dontwarn org.joda.time.**

# Keep Tink classes referenced during release build
-keep class com.google.crypto.tink.** { *; }

# WorkManager's Startup initializer and Room-generated database are loaded reflectively.
-keep class androidx.work.impl.WorkManagerInitializer { *; }
-keep class androidx.work.impl.WorkDatabase_Impl { *; }

# AndroidX Startup discovers initializers from manifest metadata.
-keep class androidx.startup.InitializationProvider { *; }
-keep interface androidx.startup.Initializer
-keep class * implements androidx.startup.Initializer { *; }

# Capacitor updater classes are also referenced reflectively at runtime.
-keep class ee.forgr.capacitor_updater.** { *; }
