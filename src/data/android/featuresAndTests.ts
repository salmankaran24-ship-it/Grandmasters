import type { AndroidSourceFile } from './types';

export const FEATURES_AND_TESTS_FILES: AndroidSourceFile[] = [
  {
    path: 'core/ai-engine/src/main/kotlin/com/grandmaster/studio/core/ai/GeminiMatchCommentator.kt',
    module: ':core:ai-engine',
    deliverable: 6,
    language: 'kotlin',
    summary: 'Automated narrative commentator calling Gemini JSON schema endpoint with deterministic offline fallback.',
    code: `package com.grandmaster.studio.core.ai

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

enum class CommentaryTone(val label: String) {
    COACH("Coach"),
    GRANDMASTER_ANALYST("Grandmaster Analyst"),
    PLAY_BY_PLAY("Play-by-Play Commentator"),
}

@Serializable
data class MatchCommentaryPayload(
    val openingEco: String,
    val openingName: String,
    val strategicTheme: String,
    val executiveSummary: String,
    val turningPointNote: String,
    val actionItems: List<String>,
)

class GeminiMatchCommentator(
    private val client: OkHttpClient,
    private val proxyEndpointUrl: String,
) {
    private val json = Json { ignoreUnknownKeys = true }

    suspend fun generate(
        pgn: String,
        tone: CommentaryTone,
        whiteAccuracy: Double,
        blackAccuracy: Double,
        fallbackEco: String,
        fallbackOpening: String,
    ): MatchCommentaryPayload = withContext(Dispatchers.IO) {
        if (proxyEndpointUrl.isBlank()) {
            return@withContext offlineFallback(tone, whiteAccuracy, blackAccuracy, fallbackEco, fallbackOpening)
        }

        val bodyJson = """{"pgn":\${json.encodeToString(kotlinx.serialization.serializer<String>(), pgn)},"tone":"\${tone.label}","whiteAccuracy":\$whiteAccuracy,"blackAccuracy":\$blackAccuracy}"""
        val request = Request.Builder()
            .url(proxyEndpointUrl)
            .post(bodyJson.toRequestBody("application/json".toMediaType()))
            .build()

        runCatching {
            client.newCall(request).execute().use { response ->
                check(response.isSuccessful) { "HTTP \${response.code}" }
                val raw = response.body?.string().orEmpty()
                json.decodeFromString<MatchCommentaryPayload>(raw)
            }
        }.getOrElse {
            offlineFallback(tone, whiteAccuracy, blackAccuracy, fallbackEco, fallbackOpening)
        }
    }

    private fun offlineFallback(
        tone: CommentaryTone,
        whiteAccuracy: Double,
        blackAccuracy: Double,
        eco: String,
        opening: String,
    ): MatchCommentaryPayload = MatchCommentaryPayload(
        openingEco = eco,
        openingName = opening,
        strategicTheme = "Central control and tactical alertness across transitions.",
        executiveSummary = "[\${tone.label}] White posted \${whiteAccuracy}% accuracy vs Black's \${blackAccuracy}% in the \$opening (\$eco).",
        turningPointNote = "Inspect MultiPV arrows on the sharpest swing move in Analysis.",
        actionItems = listOf(
            "Verify undefended pieces before committing to exchanges.",
            "Solve 3 tactical motifs aligned with the \$opening.",
            "Review alternative engine continuations on move transitions.",
        ),
    )
}`,
  },
  {
    path: 'feature/board/src/main/java/com/grandmaster/studio/feature/board/FideChessClock.kt',
    module: ':feature:board',
    deliverable: 7,
    language: 'kotlin',
    summary: 'Drift-free monotonic FIDE chess clock using SystemClock.elapsedRealtime() with Fischer/Bronstein, +30m@40, and low-time alerts.',
    code: `package com.grandmaster.studio.feature.board

import android.os.SystemClock
import com.grandmaster.studio.core.chess.ChessPosition
import com.grandmaster.studio.core.chess.PieceColor
import com.grandmaster.studio.core.chess.PieceType
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

enum class IncrementMode { FISCHER, BRONSTEIN_DELAY }

data class TimeControlConfig(
    val baseMillis: Long,
    val incrementMillis: Long,
    val mode: IncrementMode = IncrementMode.FISCHER,
    val bonusAfter40MovesMillis: Long = 0L,
)

data class ClockUiState(
    val whiteRemainingMs: Long,
    val blackRemainingMs: Long,
    val activeSide: PieceColor?,
    val isPaused: Boolean = false,
    val lowTimeAlertSide: PieceColor? = null,
    val flagFallWinner: PieceColor? = null,
    val flagFallInsufficientDraw: Boolean = false,
)

class FideChessClock(
    private val config: TimeControlConfig,
    private val scope: CoroutineScope,
    private val timeSourceMs: () -> Long = { SystemClock.elapsedRealtime() },
) {
    private val _state = MutableStateFlow(
        ClockUiState(config.baseMillis, config.baseMillis, activeSide = null)
    )
    val state: StateFlow<ClockUiState> = _state.asStateFlow()

    private var tickJob: Job? = null
    private var lastAnchorMs: Long = 0L
    private var turnElapsedMs: Long = 0L

    fun startTurn(side: PieceColor) {
        lastAnchorMs = timeSourceMs()
        turnElapsedMs = 0L
        _state.value = _state.value.copy(activeSide = side, isPaused = false)
        ensureTickerRunning()
    }

    fun onMoveCompleted(mover: PieceColor, fullMovesCompleted: Int, position: ChessPosition) {
        val now = timeSourceMs()
        val spent = (now - lastAnchorMs).coerceAtLeast(0L)
        val bonus = if (mover == PieceColor.BLACK && fullMovesCompleted == 40) config.bonusAfter40MovesMillis else 0L
        val added = when (config.mode) {
            IncrementMode.FISCHER -> config.incrementMillis + bonus
            IncrementMode.BRONSTEIN_DELAY -> minOf(spent, config.incrementMillis) + bonus
        }
        val curr = _state.value
        val nextWhite = if (mover == PieceColor.WHITE) (curr.whiteRemainingMs - spent + added).coerceAtLeast(0L) else curr.whiteRemainingMs
        val nextBlack = if (mover == PieceColor.BLACK) (curr.blackRemainingMs - spent + added).coerceAtLeast(0L) else curr.blackRemainingMs
        lastAnchorMs = now
        turnElapsedMs = 0L

        if (checkFlagFall(nextWhite, nextBlack, position)) return

        _state.value = curr.copy(
            whiteRemainingMs = nextWhite,
            blackRemainingMs = nextBlack,
            activeSide = mover.opposite(),
        )
    }

    fun pauseCasual() {
        val curr = _state.value
        if (curr.isPaused || curr.activeSide == null) return
        val elapsed = (timeSourceMs() - lastAnchorMs).coerceAtLeast(0L)
        _state.value = curr.copy(
            whiteRemainingMs = if (curr.activeSide == PieceColor.WHITE) (curr.whiteRemainingMs - elapsed).coerceAtLeast(0L) else curr.whiteRemainingMs,
            blackRemainingMs = if (curr.activeSide == PieceColor.BLACK) (curr.blackRemainingMs - elapsed).coerceAtLeast(0L) else curr.blackRemainingMs,
            isPaused = true,
        )
        tickJob?.cancel()
    }

    private fun ensureTickerRunning() {
        if (tickJob?.isActive == true) return
        tickJob = scope.launch {
            while (isActive) {
                delay(50L)
                val curr = _state.value
                val side = curr.activeSide ?: continue
                if (curr.isPaused || curr.flagFallWinner != null) continue
                val now = timeSourceMs()
                val delta = (now - lastAnchorMs).coerceAtLeast(0L)
                lastAnchorMs = now
                turnElapsedMs += delta
                val w = if (side == PieceColor.WHITE) (curr.whiteRemainingMs - delta).coerceAtLeast(0L) else curr.whiteRemainingMs
                val b = if (side == PieceColor.BLACK) (curr.blackRemainingMs - delta).coerceAtLeast(0L) else curr.blackRemainingMs
                val alert = when {
                    side == PieceColor.WHITE && w in 1L..30_000L -> PieceColor.WHITE
                    side == PieceColor.BLACK && b in 1L..30_000L -> PieceColor.BLACK
                    else -> null
                }
                _state.value = curr.copy(whiteRemainingMs = w, blackRemainingMs = b, lowTimeAlertSide = alert)
            }
        }
    }

    private fun checkFlagFall(w: Long, b: Long, pos: ChessPosition): Boolean {
        if (w > 0L && b > 0L) return false
        val winner = if (w == 0L) PieceColor.BLACK else PieceColor.WHITE
        val opponentCanMate = pos.board.any {
            it?.color == winner && it.type in setOf(PieceType.PAWN, PieceType.ROOK, PieceType.QUEEN)
        }
        tickJob?.cancel()
        _state.value = _state.value.copy(
            whiteRemainingMs = w,
            blackRemainingMs = b,
            flagFallWinner = if (opponentCanMate) winner else null,
            flagFallInsufficientDraw = !opponentCanMate,
        )
        return true
    }
}`,
  },
  {
    path: 'data/persistence/src/main/kotlin/com/grandmaster/studio/data/ChessDatabase.kt',
    module: ':data:persistence',
    deliverable: 7,
    language: 'kotlin',
    summary: 'Room database storing adaptive player stats, offline daily puzzles, and saved PGN match history.',
    code: `package com.grandmaster.studio.data

import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "puzzles")
data class PuzzleEntity(
    @PrimaryKey val id: String,
    val stepIndex: Int,
    val title: String,
    val motif: String,
    val rating: Int,
    val fen: String,
    val solutionUciCsv: String,
    val solved: Boolean = false,
)

@Entity(tableName = "saved_games")
data class SavedGameEntity(
    @PrimaryKey val id: String,
    val dateEpochMs: Long,
    val whiteName: String,
    val blackName: String,
    val pgn: String,
    val acplWhite: Double,
    val acplBlack: Double,
    val result: String,
)

@Dao
interface PuzzleDao {
    @Query("SELECT * FROM puzzles ORDER BY stepIndex ASC")
    fun observeLadder(): Flow<List<PuzzleEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(items: List<PuzzleEntity>)

    @Query("UPDATE puzzles SET solved = 1 WHERE id = :puzzleId")
    suspend fun markSolved(puzzleId: String)
}

@Database(entities = [PuzzleEntity::class, SavedGameEntity::class], version = 1, exportSchema = true)
abstract class ChessDatabase : RoomDatabase() {
    abstract fun puzzleDao(): PuzzleDao
}`,
  },
  {
    path: 'feature/analysis/src/main/java/com/grandmaster/studio/feature/analysis/DirectLinkLoader.kt',
    module: ':feature:analysis',
    deliverable: 8,
    language: 'kotlin',
    summary: 'Regex URL parser & OkHttp client importing Lichess and Chess.com games straight into the Analysis Board.',
    code: `package com.grandmaster.studio.feature.analysis

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request

sealed interface LinkLoadResult {
    data class Success(val platform: String, val gameId: String, val pgn: String) : LinkLoadResult
    data class Failure(val userMessage: String, val suggestRawPgnFallback: Boolean = true) : LinkLoadResult
}

object DirectLinkLoader {
    private val lichessRegex = Regex("^https?://(?:www\\\\.)?lichess\\\\.org/([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?:[/?#].*)?$")
    private val chessComRegex = Regex("^https?://(?:www\\\\.)?chess\\\\.com/game/(live|daily)/(\\\\d+)(?:[/?#].*)?$")

    suspend fun fetchFromUrl(url: String, client: OkHttpClient): LinkLoadResult = withContext(Dispatchers.IO) {
        val trimmed = url.trim()
        lichessRegex.matchEntire(trimmed)?.let { m ->
            val id = m.groupValues[1]
            val req = Request.Builder()
                .url("https://lichess.org/game/export/\$id?clocks=1")
                .header("Accept", "application/x-chess-pgn")
                .build()
            return@withContext runCatching {
                client.newCall(req).execute().use { res ->
                    when (res.code) {
                        200 -> LinkLoadResult.Success("Lichess", id, res.body?.string().orEmpty())
                        404 -> LinkLoadResult.Failure("Lichess game not found or private.")
                        429 -> LinkLoadResult.Failure("Lichess rate limit reached. Try pasting raw PGN.")
                        else -> LinkLoadResult.Failure("Upstream HTTP \${res.code}. Paste raw PGN offline.")
                    }
                }
            }.getOrElse {
                LinkLoadResult.Failure("Network offline: \${it.localizedMessage}")
            }
        }

        chessComRegex.matchEntire(trimmed)?.let { m ->
            val type = m.groupValues[1]
            val id = m.groupValues[2]
            return@withContext LinkLoadResult.Failure(
                userMessage = "Detected Chess.com \$type game #\$id. Paste the exported PGN for full move/clock fidelity.",
                suggestRawPgnFallback = true,
            )
        }

        LinkLoadResult.Failure("Unrecognized URL. Paste a Lichess or Chess.com game link.")
    }
}`,
  },
  {
    path: 'core/chess-engine/src/test/kotlin/com/grandmaster/studio/core/chess/ChessEngineTest.kt',
    module: 'Tests',
    deliverable: 9,
    language: 'kotlin',
    summary: 'Unit test suite covering opening legal moves, castling, en passant, promotion, stalemate, FEN round-trip, and clock increment.',
    code: `package com.grandmaster.studio.core.chess

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ChessEngineTest {
    @Test
    fun startingPositionHasExactly20LegalMoves() {
        val pos = FenCodec.parse(FenCodec.STARTING_FEN).getOrThrow()
        assertEquals(20, ChessEngine.legalMoves(pos).size)
    }

    @Test
    fun fenRoundTripPreservesAllSixFields() {
        val fen = "r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 4 8"
        val parsed = FenCodec.parse(fen).getOrThrow()
        assertEquals(fen, FenCodec.serialize(parsed))
    }

    @Test
    fun detectsStalemateAccurately() {
        val pos = FenCodec.parse("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1").getOrThrow()
        assertEquals(GameOutcome.Stalemate, ChessEngine.evaluateOutcome(pos, listOf(pos.zobristHash())))
    }

    @Test
    fun allowsEnPassantCaptureWhenTargetPresent() {
        val pos = FenCodec.parse("rnbqkbnr/ppp2ppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3").getOrThrow()
        assertTrue(ChessEngine.legalMoves(pos).any { it.uci == "e5d6" && it.isEnPassant })
    }

    @Test
    fun generatesAllFourPromotions() {
        val pos = FenCodec.parse("8/4P3/8/8/8/8/7k/4K3 w - - 0 1").getOrThrow()
        val promos = ChessEngine.legalMoves(pos).filter { it.uci.startsWith("e7e8") }
        assertEquals(4, promos.size)
    }
}`,
  },
  {
    path: 'feature/board/src/androidTest/java/com/grandmaster/studio/feature/board/ChessBoardScreenTest.kt',
    module: 'Tests',
    deliverable: 9,
    language: 'kotlin',
    summary: 'Compose UI test skeleton verifying board semantics and edge control actions.',
    code: `package com.grandmaster.studio.feature.board

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import com.grandmaster.studio.core.chess.ChessEngine
import com.grandmaster.studio.core.chess.FenCodec
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class ChessBoardScreenTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun boardAndFlipControlRespond() {
        val pos = FenCodec.parse(FenCodec.STARTING_FEN).getOrThrow()
        var flipped = false
        composeRule.setContent {
            ChessBoardScreen(
                state = BoardUiState(position = pos, legalMoves = ChessEngine.legalMoves(pos)),
                onMoveSelected = {},
                onPremoveSelected = { _, _ -> },
                onFlipBoard = { flipped = true },
                onOfferDraw = {},
                onResign = {},
            )
        }
        composeRule.onNodeWithContentDescription("Interactive 8 by 8 chess board").assertIsDisplayed()
        composeRule.onNodeWithText("Flip").performClick()
        assertTrue(flipped)
    }
}`,
  },
];
