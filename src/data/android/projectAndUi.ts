import type { AndroidSourceFile } from './types';

export const PROJECT_AND_UI_FILES: AndroidSourceFile[] = [
  {
    path: 'settings.gradle.kts',
    module: 'Root & Gradle',
    deliverable: 1,
    language: 'kotlin',
    summary: 'Multi-module Clean Architecture Gradle settings declaration.',
    code: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "GrandmasterStudio"

include(":app")
include(":core:chess-engine")
include(":core:ai-engine")
include(":feature:board")
include(":feature:analysis")
include(":feature:puzzles")
include(":feature:settings")
include(":data:persistence")`,
  },
  {
    path: 'gradle/libs.versions.toml',
    module: 'Root & Gradle',
    deliverable: 1,
    language: 'toml',
    summary: 'Centralized Gradle Version Catalog for Kotlin, Compose BOM, Hilt, Room, DataStore, and OkHttp.',
    code: `[versions]
agp = "8.7.2"
kotlin = "2.0.21"
ksp = "2.0.21-1.0.27"
composeBom = "2024.11.00"
activityCompose = "1.9.3"
coreKtx = "1.15.0"
lifecycle = "2.8.7"
navigationCompose = "2.8.4"
hilt = "2.52"
hiltNavCompose = "1.2.0"
room = "2.6.1"
datastore = "1.1.1"
coroutines = "1.9.0"
serialization = "1.7.3"
okhttp = "4.12.0"
junit = "4.13.2"
espresso = "3.6.1"
composeTest = "1.7.5"

[libraries]
androidx-core-ktx = { module = "androidx.core:core-ktx", version.ref = "coreKtx" }
androidx-activity-compose = { module = "androidx.activity:activity-compose", version.ref = "activityCompose" }
androidx-lifecycle-runtime-compose = { module = "androidx.lifecycle:lifecycle-runtime-compose", version.ref = "lifecycle" }
androidx-lifecycle-viewmodel-compose = { module = "androidx.lifecycle:lifecycle-viewmodel-compose", version.ref = "lifecycle" }
androidx-compose-bom = { module = "androidx.compose:compose-bom", version.ref = "composeBom" }
androidx-compose-ui = { module = "androidx.compose.ui:ui" }
androidx-compose-ui-graphics = { module = "androidx.compose.ui:ui-graphics" }
androidx-compose-material3 = { module = "androidx.compose.material3:material3" }
androidx-compose-ui-tooling-preview = { module = "androidx.compose.ui:ui-tooling-preview" }
androidx-navigation-compose = { module = "androidx.navigation:navigation-compose", version.ref = "navigationCompose" }
hilt-android = { module = "com.google.dagger:hilt-android", version.ref = "hilt" }
hilt-compiler = { module = "com.google.dagger:hilt-android-compiler", version.ref = "hilt" }
hilt-navigation-compose = { module = "androidx.hilt:hilt-navigation-compose", version.ref = "hiltNavCompose" }
room-runtime = { module = "androidx.room:room-runtime", version.ref = "room" }
room-ktx = { module = "androidx.room:room-ktx", version.ref = "room" }
room-compiler = { module = "androidx.room:room-compiler", version.ref = "room" }
datastore-preferences = { module = "androidx.datastore:datastore-preferences", version.ref = "datastore" }
kotlinx-coroutines-core = { module = "org.jetbrains.kotlinx:kotlinx-coroutines-core", version.ref = "coroutines" }
kotlinx-coroutines-android = { module = "org.jetbrains.kotlinx:kotlinx-coroutines-android", version.ref = "coroutines" }
kotlinx-coroutines-test = { module = "org.jetbrains.kotlinx:kotlinx-coroutines-test", version.ref = "coroutines" }
kotlinx-serialization-json = { module = "org.jetbrains.kotlinx:kotlinx-serialization-json", version.ref = "serialization" }
okhttp = { module = "com.squareup.okhttp3:okhttp", version.ref = "okhttp" }
junit = { module = "junit:junit", version.ref = "junit" }
androidx-compose-ui-test-junit4 = { module = "androidx.compose.ui:ui-test-junit4", version.ref = "composeTest" }
androidx-compose-ui-test-manifest = { module = "androidx.compose.ui:ui-test-manifest", version.ref = "composeTest" }
androidx-espresso-core = { module = "androidx.test.espresso:espresso-core", version.ref = "espresso" }

[plugins]
android-application = { id = "com.android.application", version.ref = "agp" }
android-library = { id = "com.android.library", version.ref = "agp" }
kotlin-android = { id = "org.jetbrains.kotlin.android", version.ref = "kotlin" }
kotlin-jvm = { id = "org.jetbrains.kotlin.jvm", version.ref = "kotlin" }
kotlin-compose = { id = "org.jetbrains.kotlin.plugin.compose", version.ref = "kotlin" }
kotlin-serialization = { id = "org.jetbrains.kotlin.plugin.serialization", version.ref = "kotlin" }
hilt = { id = "com.google.dagger.hilt.android", version.ref = "hilt" }
ksp = { id = "com.google.devtools.ksp", version.ref = "ksp" }`,
  },
  {
    path: 'app/build.gradle.kts',
    module: ':app',
    deliverable: 1,
    language: 'kotlin',
    summary: 'Application Gradle config wiring Compose, Hilt, BuildConfig API key injection, and feature modules.',
    code: `plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.hilt)
    alias(libs.plugins.ksp)
}

android {
    namespace = "com.grandmaster.studio"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.grandmaster.studio"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        // Inject server/proxy endpoint or optional local key via local.properties
        val geminiEndpoint = project.findProperty("GEMINI_PROXY_URL")?.toString() ?: ""
        buildConfigField("String", "GEMINI_PROXY_URL", "\\"$geminiEndpoint\\"")
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation(project(":core:chess-engine"))
    implementation(project(":core:ai-engine"))
    implementation(project(":feature:board"))
    implementation(project(":feature:analysis"))
    implementation(project(":feature:puzzles"))
    implementation(project(":feature:settings"))
    implementation(project(":data:persistence"))

    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.hilt.android)
    ksp(libs.hilt.compiler)
    implementation(libs.hilt.navigation.compose)
}`,
  },
  {
    path: 'app/src/main/AndroidManifest.xml',
    module: ':app',
    deliverable: 1,
    language: 'xml',
    summary: 'Manifest enabling edge-to-edge shortEdges display cutout rendering and share/PGN intent filters.',
    code: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.VIBRATE" />

    <application
        android:name=".GrandmasterApp"
        android:allowBackup="true"
        android:label="Grandmaster Studio"
        android:supportsRtl="true"
        android:theme="@style/Theme.GrandmasterStudio.EdgeToEdge">

        <!-- Theme must define:
             <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
             <item name="android:statusBarColor">@android:color/transparent</item>
             <item name="android:navigationBarColor">@android:color/transparent</item>
        -->
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:configChanges="orientation|screenSize|screenLayout|keyboardHidden"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>

            <!-- Direct share / open support for Chess.com and Lichess links & .pgn files -->
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="text/plain" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:mimeType="application/x-chess-pgn" />
            </intent-filter>
        </activity>
    </application>
</manifest>`,
  },
  {
    path: 'app/src/main/java/com/grandmaster/studio/MainActivity.kt',
    module: ':app',
    deliverable: 2,
    language: 'kotlin',
    summary: 'ComponentActivity calling enableEdgeToEdge() before setContent with focus re-application for immersive bars.',
    code: `package com.grandmaster.studio

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import dagger.hilt.android.AndroidEntryPoint
import com.grandmaster.studio.feature.board.ImmersiveSystemBars
import com.grandmaster.studio.feature.board.reapplyImmersiveIfNeeded

@AndroidEntryPoint
class MainActivity : ComponentActivity() {

    private val isImmersiveRoute = mutableStateOf(true)
    private val sharedTextState = mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        // Must execute BEFORE setContent so edge-to-edge layout spans behind system bars & cutouts
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.Transparent.toArgb()),
            navigationBarStyle = SystemBarStyle.dark(Color.Transparent.toArgb()),
        )
        super.onCreate(savedInstanceState)

        handleIncomingIntent(intent)

        setContent {
            MaterialTheme {
                // Dynamically hides system bars on active board, analysis, and puzzle screens
                ImmersiveSystemBars(isImmersive = isImmersiveRoute.value)

                Surface(modifier = Modifier.fillMaxSize()) {
                    GrandmasterNavHost(
                        incomingSharedText = sharedTextState.value,
                        onConsumeSharedText = { sharedTextState.value = null },
                        onImmersiveChanged = { isImmersiveRoute.value = it },
                    )
                }
            }
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus && isImmersiveRoute.value) {
            window.reapplyImmersiveIfNeeded()
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIncomingIntent(intent)
    }

    private fun handleIncomingIntent(intent: Intent?) {
        if (intent?.action == Intent.ACTION_SEND && intent.type == "text/plain") {
            sharedTextState.value = intent.getStringExtra(Intent.EXTRA_TEXT)
        }
    }
}`,
  },
  {
    path: 'feature/board/src/main/java/com/grandmaster/studio/feature/board/ImmersiveSystemBars.kt',
    module: ':feature:board',
    deliverable: 2,
    language: 'kotlin',
    summary: 'Lifecycle-aware WindowInsetsControllerCompat helper hiding system bars cleanly during active gameplay.',
    code: `package com.grandmaster.studio.feature.board

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.view.Window
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner

@Composable
fun ImmersiveSystemBars(isImmersive: Boolean) {
    val view = LocalView.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val currentImmersive = rememberUpdatedState(isImmersive)

    DisposableEffect(view, lifecycleOwner, isImmersive) {
        val window = view.context.findActivity()?.window ?: return@DisposableEffect onDispose {}
        val controller = WindowCompat.getInsetsController(window, view)

        fun applyBars(immersive: Boolean) {
            if (immersive) {
                controller.systemBarsBehavior =
                    WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                controller.hide(WindowInsetsCompat.Type.systemBars())
            } else {
                controller.show(WindowInsetsCompat.Type.systemBars())
            }
        }

        applyBars(currentImmersive.value)

        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME && currentImmersive.value) {
                applyBars(true)
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)

        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            if (currentImmersive.value) {
                controller.show(WindowInsetsCompat.Type.systemBars())
            }
        }
    }
}

fun Window.reapplyImmersiveIfNeeded() {
    val controller = WindowCompat.getInsetsController(this, decorView)
    controller.systemBarsBehavior =
        WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    controller.hide(WindowInsetsCompat.Type.systemBars())
}

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}`,
  },
  {
    path: 'feature/board/src/main/java/com/grandmaster/studio/feature/board/ChessBoardScreen.kt',
    module: ':feature:board',
    deliverable: 2,
    language: 'kotlin',
    summary: 'Edge-to-edge immersive board screen with Compose Canvas rendering, tap/drag input, premoves, and safe horizontal edge controls.',
    code: `package com.grandmaster.studio.feature.board

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.grandmaster.studio.core.chess.ChessMove
import com.grandmaster.studio.core.chess.ChessPosition
import com.grandmaster.studio.core.chess.Square

enum class BoardPalette(
    val light: Color,
    val dark: Color,
    val lastLight: Color,
    val lastDark: Color,
) {
    CLASSIC_WOOD(Color(0xFFF0D9B5), Color(0xFFB58863), Color(0xFFF7EC74), Color(0xFFDAC34B)),
    EMERALD_TOURNAMENT(Color(0xFFE8ECE3), Color(0xFF527962), Color(0xFFCFE38B), Color(0xFF87A96B)),
    SLATE_MINIMAL(Color(0xFFDCE2E8), Color(0xFF607080), Color(0xFF9AC8EB), Color(0xFF5B8FB9)),
}

data class BoardUiState(
    val position: ChessPosition,
    val legalMoves: List<ChessMove>,
    val lastMove: ChessMove? = null,
    val premove: Pair<Int, Int>? = null,
    val isFlipped: Boolean = false,
    val palette: BoardPalette = BoardPalette.EMERALD_TOURNAMENT,
    val showCoordinates: Boolean = true,
    val checkSquare: Int = -1,
    val whiteClockFormatted: String = "5:00",
    val blackClockFormatted: String = "5:00",
    val botDialogue: String? = null,
)

@Composable
fun ChessBoardScreen(
    state: BoardUiState,
    onMoveSelected: (ChessMove) -> Unit,
    onPremoveSelected: (Int, Int) -> Unit,
    onFlipBoard: () -> Unit,
    onOfferDraw: () -> Unit,
    onResign: () -> Unit,
) {
    // True edge-to-edge: NO Scaffold inner padding, NO statusBarsPadding(), NO systemBarsPadding()
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF0D1013))
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 16.dp), // Minimal safe inset avoiding Android back-swipe on a/h files
            verticalArrangement = Arrangement.SpaceBetween,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            // Top opponent strip & clock
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 20.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(text = state.botDialogue ?: "Grandmaster Studio", color = Color(0xFFEDF1F4))
                Text(
                    text = if (state.isFlipped) state.whiteClockFormatted else state.blackClockFormatted,
                    color = Color(0xFF10B981),
                )
            }

            InteractiveBoardCanvas(
                state = state,
                onMoveSelected = onMoveSelected,
                onPremoveSelected = onPremoveSelected,
                modifier = Modifier
                    .fillMaxWidth()
                    .widthIn(max = 560.dp)
                    .aspectRatio(1f),
            )

            // Bottom player strip & minimal edge-safe controls
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 20.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = if (state.isFlipped) state.blackClockFormatted else state.whiteClockFormatted,
                    color = Color(0xFFEDF1F4),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextButton(onClick = onFlipBoard) { Text("Flip") }
                    TextButton(onClick = onOfferDraw) { Text("Draw") }
                    Button(onClick = onResign) { Text("Resign") }
                }
            }
        }
    }
}

@Composable
private fun InteractiveBoardCanvas(
    state: BoardUiState,
    onMoveSelected: (ChessMove) -> Unit,
    onPremoveSelected: (Int, Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    var selectedSq by remember { mutableStateOf<Int?>(null) }
    var dragSq by remember { mutableStateOf<Int?>(null) }
    var dragOffset by remember { mutableStateOf(Offset.Zero) }
    val pulse by animateFloatAsState(
        targetValue = if (state.checkSquare >= 0) 1f else 0f,
        animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
        label = "checkPulse",
    )

    fun offsetToSquare(offset: Offset, boardSizePx: Float): Int? {
        if (offset.x < 0f || offset.y < 0f || offset.x >= boardSizePx || offset.y >= boardSizePx) return null
        val cell = boardSizePx / 8f
        val col = (offset.x / cell).toInt().coerceIn(0, 7)
        val row = (offset.y / cell).toInt().coerceIn(0, 7)
        val file = if (state.isFlipped) 7 - col else col
        val rank = if (state.isFlipped) 7 - row else row
        return rank * 8 + file
    }

    Canvas(
        modifier = modifier
            .semantics { contentDescription = "Interactive 8 by 8 chess board" }
            .pointerInput(state.position, state.isFlipped) {
                detectTapGestures { offset ->
                    val sq = offsetToSquare(offset, size.width.toFloat()) ?: return@detectTapGestures
                    val from = selectedSq
                    if (from != null && from != sq) {
                        val hit = state.legalMoves.firstOrNull { it.from == from && it.to == sq }
                        if (hit != null) {
                            onMoveSelected(hit)
                            selectedSq = null
                            return@detectTapGestures
                        } else if (state.position.board[from]?.color != state.position.turn) {
                            onPremoveSelected(from, sq)
                            selectedSq = null
                            return@detectTapGestures
                        }
                    }
                    selectedSq = if (state.position.board[sq] != null) sq else null
                }
            }
            .pointerInput(state.position, state.isFlipped) {
                detectDragGestures(
                    onDragStart = { start ->
                        val sq = offsetToSquare(start, size.width.toFloat())
                        if (sq != null && state.position.board[sq] != null) {
                            dragSq = sq
                            selectedSq = sq
                            dragOffset = start
                        }
                    },
                    onDrag = { change, _ ->
                        dragOffset = change.position
                        change.consume()
                    },
                    onDragEnd = {
                        val from = dragSq
                        val to = offsetToSquare(dragOffset, size.width.toFloat())
                        if (from != null && to != null && from != to) {
                            val hit = state.legalMoves.firstOrNull { it.from == from && it.to == to }
                            if (hit != null) onMoveSelected(hit)
                            else onPremoveSelected(from, to)
                        }
                        dragSq = null
                        selectedSq = null
                    },
                    onDragCancel = { dragSq = null },
                )
            }
    ) {
        val cell = size.width / 8f
        val legalTargets = selectedSq?.let { s ->
            state.legalMoves.filter { it.from == s }.map { it.to }.toSet()
        } ?: emptySet()

        for (vRow in 0 until 8) {
            for (vCol in 0 until 8) {
                val r = if (state.isFlipped) 7 - vRow else vRow
                val f = if (state.isFlipped) 7 - vCol else vCol
                val sq = r * 8 + f
                val isLight = (r + f) % 2 == 0
                val isLast = state.lastMove?.let { it.from == sq || it.to == sq } == true

                val bg = when {
                    isLast && isLight -> state.palette.lastLight
                    isLast -> state.palette.lastDark
                    isLight -> state.palette.light
                    else -> state.palette.dark
                }
                val topLeft = Offset(vCol * cell, vRow * cell)
                drawRect(color = bg, topLeft = topLeft, size = Size(cell, cell))

                if (selectedSq == sq) {
                    drawRect(color = Color(0x6610B981), topLeft = topLeft, size = Size(cell, cell))
                }
                if (state.premove?.let { it.first == sq || it.second == sq } == true) {
                    drawRect(color = Color(0x660EA5E9), topLeft = topLeft, size = Size(cell, cell))
                }
                if (sq == state.checkSquare && pulse > 0f) {
                    drawRect(
                        brush = Brush.radialGradient(
                            colors = listOf(Color(0xDDDC2626), Color.Transparent),
                            center = Offset(topLeft.x + cell / 2f, topLeft.y + cell / 2f),
                            radius = cell * 0.65f,
                        ),
                        topLeft = topLeft,
                        size = Size(cell, cell),
                    )
                }
                if (sq in legalTargets) {
                    drawCircle(
                        color = Color(0x44000000),
                        radius = if (state.position.board[sq] != null) cell * 0.42f else cell * 0.14f,
                        center = Offset(topLeft.x + cell / 2f, topLeft.y + cell / 2f),
                    )
                }
            }
        }
    }
}`,
  },
];
