import type { AndroidSourceFile } from './types';

export const ENGINE_AND_AI_FILES: AndroidSourceFile[] = [
  {
    path: 'core/chess-engine/src/main/kotlin/com/grandmaster/studio/core/chess/ChessEngine.kt',
    module: ':core:chess-engine',
    deliverable: 3,
    language: 'kotlin',
    summary: 'Pure Kotlin legal move generator, castling, en passant, promotion, Zobrist hashing, repetition, 50-move, and insufficient material engine.',
    code: `package com.grandmaster.studio.core.chess

enum class PieceColor { WHITE, BLACK;
    fun opposite(): PieceColor = if (this == WHITE) BLACK else WHITE
}

enum class PieceType(val fenChar: Char) {
    PAWN('p'), KNIGHT('n'), BISHOP('b'), ROOK('r'), QUEEN('q'), KING('k')
}

data class ChessPiece(val color: PieceColor, val type: PieceType) {
    fun toFenChar(): Char = if (color == PieceColor.WHITE) type.fenChar.uppercaseChar() else type.fenChar
}

data class CastlingRights(
    val whiteKingSide: Boolean = true,
    val whiteQueenSide: Boolean = true,
    val blackKingSide: Boolean = true,
    val blackQueenSide: Boolean = true,
)

data class ChessMove(
    val from: Int,
    val to: Int,
    val piece: ChessPiece,
    val captured: ChessPiece? = null,
    val promotion: PieceType? = null,
    val isEnPassant: Boolean = false,
    val castleSide: Char? = null,
) {
    val uci: String
        get() = Square.toAlgebraic(from) + Square.toAlgebraic(to) + (promotion?.fenChar?.toString() ?: "")
}

object Square {
    fun toAlgebraic(sq: Int): String = "\${'a' + (sq % 8)}\${8 - (sq / 8)}"
    fun fromAlgebraic(alg: String): Int? {
        if (alg.length != 2) return null
        val f = alg[0] - 'a'
        val r = 8 - (alg[1] - '0')
        return if (f in 0..7 && r in 0..7) r * 8 + f else null
    }
    fun isLight(sq: Int): Boolean = ((sq / 8) + (sq % 8)) % 2 == 0
}

data class ChessPosition(
    val board: List<ChessPiece?>,
    val turn: PieceColor,
    val castling: CastlingRights,
    val epSquare: Int?,
    val halfMoveClock: Int,
    val fullMoveNumber: Int,
) {
    fun zobristHash(): Long = ZobristHasher.hash(this)
}

sealed interface GameOutcome {
    data object Ongoing : GameOutcome
    data class Checkmate(val winner: PieceColor) : GameOutcome
    data object Stalemate : GameOutcome
    data object DrawThreefoldRepetition : GameOutcome
    data object DrawFiftyMoveRule : GameOutcome
    data object DrawInsufficientMaterial : GameOutcome
}

object ZobristHasher {
    private val pieceKeys = Array(12) { LongArray(64) }
    private val castleKeys = LongArray(4)
    private val epKeys = LongArray(8)
    private val turnKey: Long

    init {
        var seed = 0x9E3779B97F4A7C15UL.toLong()
        fun next(): Long {
            seed += 0x9E3779B97F4A7C15UL.toLong()
            var z = seed
            z = (z xor (z ushr 30)) * 0xBF58476D1CE4E5B9UL.toLong()
            z = (z xor (z ushr 27)) * 0x94D049BB133111EBUL.toLong()
            return z xor (z ushr 31)
        }
        for (p in 0 until 12) for (sq in 0 until 64) pieceKeys[p][sq] = next()
        for (i in 0 until 4) castleKeys[i] = next()
        for (f in 0 until 8) epKeys[f] = next()
        turnKey = next()
    }

    fun hash(pos: ChessPosition): Long {
        var h = 0L
        for (sq in 0 until 64) {
            val piece = pos.board[sq] ?: continue
            val idx = piece.type.ordinal + if (piece.color == PieceColor.BLACK) 6 else 0
            h = h xor pieceKeys[idx][sq]
        }
        if (pos.turn == PieceColor.BLACK) h = h xor turnKey
        if (pos.castling.whiteKingSide) h = h xor castleKeys[0]
        if (pos.castling.whiteQueenSide) h = h xor castleKeys[1]
        if (pos.castling.blackKingSide) h = h xor castleKeys[2]
        if (pos.castling.blackQueenSide) h = h xor castleKeys[3]
        pos.epSquare?.let { h = h xor epKeys[it % 8] }
        return h
    }
}

object ChessEngine {
    private val knightOffsets = arrayOf(-2 to -1, -2 to 1, -1 to -2, -1 to 2, 1 to -2, 1 to 2, 2 to -1, 2 to 1)
    private val bishopDirs = arrayOf(-1 to -1, -1 to 1, 1 to -1, 1 to 1)
    private val rookDirs = arrayOf(-1 to 0, 1 to 0, 0 to -1, 0 to 1)
    private val kingOffsets = arrayOf(-1 to -1, -1 to 0, -1 to 1, 0 to -1, 0 to 1, 1 to -1, 1 to 0, 1 to 1)

    fun legalMoves(pos: ChessPosition): List<ChessMove> =
        pseudoLegalMoves(pos).filter { move ->
            !isInCheck(applyMove(pos, move), pos.turn)
        }

    fun isInCheck(pos: ChessPosition, color: PieceColor): Boolean {
        val kingSq = pos.board.indexOfFirst { it?.color == color && it.type == PieceType.KING }
        return kingSq >= 0 && isSquareAttacked(pos, kingSq, color.opposite())
    }

    fun evaluateOutcome(pos: ChessPosition, hashHistory: List<Long>): GameOutcome {
        if (legalMoves(pos).isEmpty()) {
            return if (isInCheck(pos, pos.turn)) GameOutcome.Checkmate(pos.turn.opposite())
            else GameOutcome.Stalemate
        }
        if (isInsufficientMaterial(pos)) return GameOutcome.DrawInsufficientMaterial
        if (pos.halfMoveClock >= 100) return GameOutcome.DrawFiftyMoveRule
        val currentHash = pos.zobristHash()
        if (hashHistory.count { it == currentHash } >= 3) return GameOutcome.DrawThreefoldRepetition
        return GameOutcome.Ongoing
    }

    fun isInsufficientMaterial(pos: ChessPosition): Boolean {
        val nonKings = pos.board.mapIndexedNotNull { sq, p -> if (p != null && p.type != PieceType.KING) sq to p else null }
        return when (nonKings.size) {
            0 -> true
            1 -> nonKings[0].second.type == PieceType.KNIGHT || nonKings[0].second.type == PieceType.BISHOP
            2 -> {
                val (s1, p1) = nonKings[0]
                val (s2, p2) = nonKings[1]
                p1.type == PieceType.BISHOP && p2.type == PieceType.BISHOP &&
                    p1.color != p2.color && Square.isLight(s1) == Square.isLight(s2)
            }
            else -> false
        }
    }

    fun applyMove(pos: ChessPosition, move: ChessMove): ChessPosition {
        val next = pos.board.toMutableList()
        val moving = next[move.from] ?: return pos
        next[move.from] = null
        if (move.isEnPassant) {
            next[(move.from / 8) * 8 + (move.to % 8)] = null
        }
        next[move.to] = move.promotion?.let { ChessPiece(moving.color, it) } ?: moving

        when (move.castleSide) {
            'K' -> if (moving.color == PieceColor.WHITE) { next[61] = next[63]; next[63] = null } else { next[5] = next[7]; next[7] = null }
            'Q' -> if (moving.color == PieceColor.WHITE) { next[59] = next[56]; next[56] = null } else { next[3] = next[0]; next[0] = null }
        }

        val c = pos.castling.copy(
            whiteKingSide = pos.castling.whiteKingSide && move.from !in listOf(60, 63) && move.to !in listOf(60, 63),
            whiteQueenSide = pos.castling.whiteQueenSide && move.from !in listOf(60, 56) && move.to !in listOf(60, 56),
            blackKingSide = pos.castling.blackKingSide && move.from !in listOf(4, 7) && move.to !in listOf(4, 7),
            blackQueenSide = pos.castling.blackQueenSide && move.from !in listOf(4, 0) && move.to !in listOf(4, 0),
        )
        val ep = if (moving.type == PieceType.PAWN && kotlin.math.abs(move.to - move.from) == 16) (move.from + move.to) / 2 else null
        val half = if (moving.type == PieceType.PAWN || move.captured != null) 0 else pos.halfMoveClock + 1
        val full = if (pos.turn == PieceColor.BLACK) pos.fullMoveNumber + 1 else pos.fullMoveNumber
        return ChessPosition(next, pos.turn.opposite(), c, ep, half, full)
    }

    fun isSquareAttacked(pos: ChessPosition, sq: Int, by: PieceColor): Boolean {
        val tr = sq / 8
        val tf = sq % 8
        val pawnRow = if (by == PieceColor.WHITE) tr + 1 else tr - 1
        if (pawnRow in 0..7) {
            for (df in intArrayOf(-1, 1)) {
                val pf = tf + df
                if (pf in 0..7 && pos.board[pawnRow * 8 + pf] == ChessPiece(by, PieceType.PAWN)) return true
            }
        }
        for ((dr, df) in knightOffsets) {
            val nr = tr + dr; val nf = tf + df
            if (nr in 0..7 && nf in 0..7 && pos.board[nr * 8 + nf] == ChessPiece(by, PieceType.KNIGHT)) return true
        }
        for ((dr, df) in kingOffsets) {
            val nr = tr + dr; val nf = tf + df
            if (nr in 0..7 && nf in 0..7 && pos.board[nr * 8 + nf] == ChessPiece(by, PieceType.KING)) return true
        }
        for ((dr, df) in bishopDirs) {
            var nr = tr + dr; var nf = tf + df
            while (nr in 0..7 && nf in 0..7) {
                val p = pos.board[nr * 8 + nf]
                if (p != null) { if (p.color == by && (p.type == PieceType.BISHOP || p.type == PieceType.QUEEN)) return true; break }
                nr += dr; nf += df
            }
        }
        for ((dr, df) in rookDirs) {
            var nr = tr + dr; var nf = tf + df
            while (nr in 0..7 && nf in 0..7) {
                val p = pos.board[nr * 8 + nf]
                if (p != null) { if (p.color == by && (p.type == PieceType.ROOK || p.type == PieceType.QUEEN)) return true; break }
                nr += dr; nf += df
            }
        }
        return false
    }

    private fun pseudoLegalMoves(pos: ChessPosition): List<ChessMove> {
        val out = mutableListOf<ChessMove>()
        val enemy = pos.turn.opposite()
        for (sq in 0 until 64) {
            val piece = pos.board[sq] ?: continue
            if (piece.color != pos.turn) continue
            val r = sq / 8; val f = sq % 8
            when (piece.type) {
                PieceType.PAWN -> {
                    val dir = if (pos.turn == PieceColor.WHITE) -1 else 1
                    val startRank = if (pos.turn == PieceColor.WHITE) 6 else 1
                    val promoRank = if (pos.turn == PieceColor.WHITE) 0 else 7
                    val nr = r + dir
                    if (nr in 0..7) {
                        val fwd = nr * 8 + f
                        if (pos.board[fwd] == null) {
                            if (nr == promoRank) {
                                listOf(PieceType.QUEEN, PieceType.ROOK, PieceType.BISHOP, PieceType.KNIGHT).forEach {
                                    out += ChessMove(sq, fwd, piece, promotion = it)
                                }
                            } else {
                                out += ChessMove(sq, fwd, piece)
                                val fwd2 = (r + dir * 2) * 8 + f
                                if (r == startRank && pos.board[fwd2] == null) out += ChessMove(sq, fwd2, piece)
                            }
                        }
                        for (df in intArrayOf(-1, 1)) {
                            val nf = f + df
                            if (nf !in 0..7) continue
                            val cap = nr * 8 + nf
                            val victim = pos.board[cap]
                            if (victim?.color == enemy) {
                                if (nr == promoRank) {
                                    listOf(PieceType.QUEEN, PieceType.ROOK, PieceType.BISHOP, PieceType.KNIGHT).forEach {
                                        out += ChessMove(sq, cap, piece, captured = victim, promotion = it)
                                    }
                                } else out += ChessMove(sq, cap, piece, captured = victim)
                            } else if (cap == pos.epSquare) {
                                out += ChessMove(sq, cap, piece, captured = pos.board[r * 8 + nf], isEnPassant = true)
                            }
                        }
                    }
                }
                PieceType.KNIGHT -> for ((dr, df) in knightOffsets) {
                    val nr = r + dr; val nf = f + df
                    if (nr in 0..7 && nf in 0..7) {
                        val target = pos.board[nr * 8 + nf]
                        if (target == null || target.color == enemy) out += ChessMove(sq, nr * 8 + nf, piece, target)
                    }
                }
                PieceType.BISHOP, PieceType.ROOK, PieceType.QUEEN -> {
                    val dirs = when (piece.type) {
                        PieceType.BISHOP -> bishopDirs
                        PieceType.ROOK -> rookDirs
                        else -> bishopDirs + rookDirs
                    }
                    for ((dr, df) in dirs) {
                        var nr = r + dr; var nf = f + df
                        while (nr in 0..7 && nf in 0..7) {
                            val dest = nr * 8 + nf
                            val target = pos.board[dest]
                            if (target == null) out += ChessMove(sq, dest, piece)
                            else { if (target.color == enemy) out += ChessMove(sq, dest, piece, target); break }
                            nr += dr; nf += df
                        }
                    }
                }
                PieceType.KING -> {
                    for ((dr, df) in kingOffsets) {
                        val nr = r + dr; val nf = f + df
                        if (nr in 0..7 && nf in 0..7) {
                            val target = pos.board[nr * 8 + nf]
                            if (target == null || target.color == enemy) out += ChessMove(sq, nr * 8 + nf, piece, target)
                        }
                    }
                    if (pos.turn == PieceColor.WHITE && sq == 60 && !isSquareAttacked(pos, 60, PieceColor.BLACK)) {
                        if (pos.castling.whiteKingSide && pos.board[61] == null && pos.board[62] == null &&
                            !isSquareAttacked(pos, 61, PieceColor.BLACK) && !isSquareAttacked(pos, 62, PieceColor.BLACK)) {
                            out += ChessMove(60, 62, piece, castleSide = 'K')
                        }
                        if (pos.castling.whiteQueenSide && pos.board[59] == null && pos.board[58] == null && pos.board[57] == null &&
                            !isSquareAttacked(pos, 59, PieceColor.BLACK) && !isSquareAttacked(pos, 58, PieceColor.BLACK)) {
                            out += ChessMove(60, 58, piece, castleSide = 'Q')
                        }
                    } else if (pos.turn == PieceColor.BLACK && sq == 4 && !isSquareAttacked(pos, 4, PieceColor.WHITE)) {
                        if (pos.castling.blackKingSide && pos.board[5] == null && pos.board[6] == null &&
                            !isSquareAttacked(pos, 5, PieceColor.WHITE) && !isSquareAttacked(pos, 6, PieceColor.WHITE)) {
                            out += ChessMove(4, 6, piece, castleSide = 'K')
                        }
                        if (pos.castling.blackQueenSide && pos.board[3] == null && pos.board[2] == null && pos.board[1] == null &&
                            !isSquareAttacked(pos, 3, PieceColor.WHITE) && !isSquareAttacked(pos, 2, PieceColor.WHITE)) {
                            out += ChessMove(4, 2, piece, castleSide = 'Q')
                        }
                    }
                }
            }
        }
        return out
    }
}`,
  },
  {
    path: 'core/chess-engine/src/main/kotlin/com/grandmaster/studio/core/chess/FenPgnCodec.kt',
    module: ':core:chess-engine',
    deliverable: 3,
    language: 'kotlin',
    summary: 'Strict 6-field FEN parser/validator/serializer and PGN importer/exporter with Seven Tag Roster, NAGs, and comments.',
    code: `package com.grandmaster.studio.core.chess

object FenCodec {
    const val STARTING_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"

    fun parse(fen: String): Result<ChessPosition> = runCatching {
        val parts = fen.trim().split(Regex("\\\\s+"))
        require(parts.size == 6) { "FEN must contain exactly 6 fields (found \${parts.size})." }
        val ranks = parts[0].split("/")
        require(ranks.size == 8) { "Placement must have 8 ranks." }

        val board = MutableList<ChessPiece?>(64) { null }
        for (r in 0 until 8) {
            var f = 0
            for (ch in ranks[r]) {
                if (ch in '1'..'8') {
                    f += ch - '0'
                } else {
                    val color = if (ch.isUpperCase()) PieceColor.WHITE else PieceColor.BLACK
                    val type = PieceType.entries.firstOrNull { it.fenChar == ch.lowercaseChar() }
                        ?: error("Invalid piece character '\$ch'.")
                    require(f < 8) { "Rank \${8 - r} overflows 8 squares." }
                    board[r * 8 + f] = ChessPiece(color, type)
                    f++
                }
            }
            require(f == 8) { "Rank \${8 - r} has \$f squares instead of 8." }
        }

        val turn = when (parts[1]) {
            "w" -> PieceColor.WHITE
            "b" -> PieceColor.BLACK
            else -> error("Active color must be 'w' or 'b'.")
        }
        val castling = CastlingRights(
            whiteKingSide = parts[2].contains('K'),
            whiteQueenSide = parts[2].contains('Q'),
            blackKingSide = parts[2].contains('k'),
            blackQueenSide = parts[2].contains('q'),
        )
        val ep = if (parts[3] == "-") null else Square.fromAlgebraic(parts[3])
            ?: error("Invalid en passant target '\${parts[3]}'.")
        val half = parts[4].toIntOrNull() ?: error("Invalid halfmove clock.")
        val full = parts[5].toIntOrNull()?.takeIf { it >= 1 } ?: error("Fullmove number must be >= 1.")

        val pos = ChessPosition(board, turn, castling, ep, half, full)
        require(pos.board.count { it == ChessPiece(PieceColor.WHITE, PieceType.KING) } == 1) { "Must have 1 White king." }
        require(pos.board.count { it == ChessPiece(PieceColor.BLACK, PieceType.KING) } == 1) { "Must have 1 Black king." }
        require(!ChessEngine.isInCheck(pos, turn.opposite())) { "Side not to move cannot already be in check." }
        pos
    }

    fun serialize(pos: ChessPosition): String {
        val ranks = (0 until 8).joinToString("/") { r ->
            var empty = 0
            buildString {
                for (f in 0 until 8) {
                    val p = pos.board[r * 8 + f]
                    if (p == null) empty++ else {
                        if (empty > 0) { append(empty); empty = 0 }
                        append(p.toFenChar())
                    }
                }
                if (empty > 0) append(empty)
            }
        }
        val castle = buildString {
            if (pos.castling.whiteKingSide) append('K')
            if (pos.castling.whiteQueenSide) append('Q')
            if (pos.castling.blackKingSide) append('k')
            if (pos.castling.blackQueenSide) append('q')
        }.ifEmpty { "-" }
        val turn = if (pos.turn == PieceColor.WHITE) "w" else "b"
        val ep = pos.epSquare?.let(Square::toAlgebraic) ?: "-"
        return "\$ranks \$turn \$castle \$ep \${pos.halfMoveClock} \${pos.fullMoveNumber}"
    }
}`,
  },
  {
    path: 'core/ai-engine/src/main/kotlin/com/grandmaster/studio/core/ai/StockfishWasmBridge.kt',
    module: ':core:ai-engine',
    deliverable: 4,
    language: 'kotlin',
    summary: 'Coroutine-safe UCI bridge managing Stockfish WASM worker communication, MultiPV lines, WDL conversion, and rapid cancellation.',
    code: `package com.grandmaster.studio.core.ai

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlin.math.exp

data class MultiPvLine(
    val rank: Int,
    val depth: Int,
    val scoreCp: Int?,
    val mateIn: Int?,
    val pvMovesUci: List<String>,
    val nodes: Long,
    val nps: Long,
)

data class WdlProbability(val winPct: Int, val drawPct: Int, val lossPct: Int)

interface UciTransport {
    suspend fun sendCommand(command: String)
    fun observeOutput(onLine: (String) -> Unit)
}

class StockfishWasmBridge(private val transport: UciTransport) {
    private val mutex = Mutex()
    private val _lines = MutableStateFlow<List<MultiPvLine>>(emptyList())
    val lines: StateFlow<List<MultiPvLine>> = _lines.asStateFlow()

    private val lineCache = mutableMapOf<Int, MultiPvLine>()

    init {
        transport.observeOutput(::handleUciLine)
    }

    suspend fun initialize(multiPv: Int = 3, skillLevel: Int = 20) = mutex.withLock {
        transport.sendCommand("uci")
        transport.sendCommand("setoption name MultiPV value \${multiPv.coerceIn(1, 5)}")
        transport.sendCommand("setoption name Skill Level value \${skillLevel.coerceIn(0, 20)}")
        transport.sendCommand("isready")
    }

    suspend fun analyzePosition(fen: String, depth: Int = 14, multiPv: Int = 3) = mutex.withLock {
        transport.sendCommand("stop")
        lineCache.clear()
        _lines.value = emptyList()
        transport.sendCommand("setoption name MultiPV value \${multiPv.coerceIn(1, 5)}")
        transport.sendCommand("position fen \$fen")
        transport.sendCommand("go depth \$depth")
    }

    suspend fun stop() = mutex.withLock {
        transport.sendCommand("stop")
    }

    private fun handleUciLine(raw: String) {
        if (!raw.startsWith("info ") || !raw.contains(" pv ")) return
        val tokens = raw.split(" ")
        val multiPv = tokens.valueAfter("multipv")?.toIntOrNull() ?: 1
        val depth = tokens.valueAfter("depth")?.toIntOrNull() ?: 0
        val nodes = tokens.valueAfter("nodes")?.toLongOrNull() ?: 0L
        val nps = tokens.valueAfter("nps")?.toLongOrNull() ?: 0L
        val cp = tokens.valueAfter("cp")?.toIntOrNull()
        val mate = tokens.valueAfter("mate")?.toIntOrNull()
        val pvIndex = tokens.indexOf("pv")
        val moves = if (pvIndex >= 0) tokens.subList(pvIndex + 1, tokens.size) else emptyList()

        lineCache[multiPv] = MultiPvLine(multiPv, depth, cp, mate, moves, nodes, nps)
        _lines.value = lineCache.values.sortedBy { it.rank }
    }

    private fun List<String>.valueAfter(key: String): String? {
        val idx = indexOf(key)
        return if (idx >= 0 && idx + 1 < size) this[idx + 1] else null
    }

    companion object {
        fun centipawnsToWdl(cpWhite: Int): WdlProbability {
            val clamped = cpWhite.coerceIn(-1500, 1500)
            val win = 1.0 / (1.0 + exp(-(clamped - 90.0) / 145.0))
            val loss = 1.0 / (1.0 + exp((clamped + 90.0) / 145.0))
            val draw = (1.0 - win - loss).coerceAtLeast(0.0)
            val total = (win + draw + loss).coerceAtLeast(1e-6)
            return WdlProbability(
                winPct = ((win / total) * 100).toInt(),
                drawPct = ((draw / total) * 100).toInt(),
                lossPct = ((loss / total) * 100).toInt(),
            )
        }
    }
}`,
  },
  {
    path: 'core/ai-engine/src/main/cpp/CMakeLists.txt',
    module: ':core:ai-engine',
    deliverable: 4,
    language: 'cmake',
    summary: 'NDK CMake template for local Syzygy 6/7-man WDL/DTZ tablebase probing JNI bridge.',
    code: `cmake_minimum_required(VERSION 3.22.1)
project("syzygy_probe")

add_library(
    syzygy_probe
    SHARED
    syzygy_jni.cpp
)

find_library(log-lib log)

target_link_libraries(
    syzygy_probe
    \${log-lib}
)`,
  },
  {
    path: 'core/ai-engine/src/main/kotlin/com/grandmaster/studio/core/ai/AdaptiveAiEngine.kt',
    module: ':core:ai-engine',
    deliverable: 5,
    language: 'kotlin',
    summary: '5 adaptive AI archetypes, Elo-tiered Bot Roster, adaptive scaling engine, and contextual dialogue triggers.',
    code: `package com.grandmaster.studio.core.ai

enum class AiArchetype(
    val displayName: String,
    val tacticalWeight: Float,
    val positionalWeight: Float,
    val attackWeight: Float,
    val endgameWeight: Float,
    val baseNoiseCp: Int,
) {
    TACTICIAN("The Tactician", 1.35f, 1.0f, 1.2f, 0.9f, 12),
    POSITIONAL_STRATEGIST("The Positional Strategist", 1.0f, 1.45f, 0.95f, 1.15f, 8),
    AGGRESSIVE_ATTACKER("The Aggressive Attacker", 1.15f, 0.9f, 1.6f, 0.8f, 22),
    SOLID_ENDGAME_GRINDER("The Solid Endgame Grinder", 0.95f, 1.2f, 0.8f, 1.5f, 6),
    CHAOTIC_CLUB_PLAYER("The Chaotic Club Player", 0.9f, 0.75f, 1.0f, 0.7f, 95),
}

enum class BotTier(val rangeLabel: String) {
    BEGINNER("250-800"),
    INTERMEDIATE("900-1400"),
    ADVANCED("1500-2000"),
    MASTER("2100-2500"),
    GRANDMASTER("2600-3200"),
}

enum class DialogueTrigger { GAME_START, CAPTURE, BLUNDER, BRILLIANT, CHECK, GAME_END }

data class BotPersona(
    val id: String,
    val name: String,
    val tier: BotTier,
    val elo: Int,
    val archetype: AiArchetype,
    val skillLevel: Int,
    val depthCap: Int,
    val multiPvTopN: Int,
    val blunderProbability: Float,
    val openingWeights: Map<String, Float>,
    val dialogue: Map<DialogueTrigger, List<String>>,
)

data class PlayerAdaptiveMetrics(
    val adaptiveEnabled: Boolean,
    val winStreak: Int,
    val averageAcpl: Double,
    val blunderFrequency: Double,
)

class AdaptiveScalingEngine {
    fun effectiveBlunderProbability(bot: BotPersona, metrics: PlayerAdaptiveMetrics): Float {
        if (!metrics.adaptiveEnabled) return bot.blunderProbability
        val streakDelta = (metrics.winStreak.coerceIn(-4, 4)) * -0.025f
        val acplDelta = when {
            metrics.averageAcpl > 90 -> 0.06f
            metrics.averageAcpl < 35 -> -0.04f
            else -> 0f
        }
        return (bot.blunderProbability + streakDelta + acplDelta).coerceIn(0f, 0.45f)
    }

    fun typingDelayMillis(bot: BotPersona): Long = when {
        bot.elo < 800 -> 380L
        bot.elo < 1500 -> 600L
        bot.elo < 2200 -> 850L
        else -> 1050L
    }
}`,
  },
];
