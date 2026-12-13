---
title: Design a chess game
summary: Design a two-player chess game with polymorphic pieces, a board, turn handling and move validation that rejects moves leaving your king in check, then extend it with checkmate, special moves, undo and timers.
level: intermediate
minutes: 16
---
Chess is a favourite low-level design question because the rules are well known, so all the interview time goes into modelling. It tests whether you can give each piece its own behaviour without a giant `switch`, keep the board and the rules separate, and plan for rules that only some moves need, like castling. After this article you can draw the classes, write move validation in four languages, and answer the usual extension questions.

## Step 1: Clarify requirements

- *Who plays?* Two human players on one device or over a network. A computer opponent is out of scope.
- *Which rules?* Standard moves for all six piece types, captures, turns, and no move may leave your own king in check. Detect check and checkmate.
- *Special moves?* Castling, en passant and pawn promotion are real rules. Agree to design for them and code them as extensions if time allows.
- *Extras?* Undo, move history in standard notation, game clocks, resign and draw offers.

**Non-functional:** adding a new piece type or rule (for a chess variant) should not mean editing every class; the core logic must be testable without a user interface.

## Step 2: Entities

| Entity | Responsibility |
|---|---|
| `Color` | White or black, with `other()` |
| `Piece` (abstract) | Colour and `canMove(board, from, to)`: the piece's own movement rule |
| `King`, `Queen`, `Rook`, `Bishop`, `Knight`, `Pawn` | Each overrides `canMove` |
| `Board` | 8×8 grid of squares; what is on each square; path checks; "is this square attacked?" |
| `Move` | From, to, moving piece, captured piece, special flags; enough to undo |
| `Player` | Name, colour, clock |
| `Game` | Whose turn, applying and validating moves, history, status (active, check, checkmate, stalemate, resigned) |

```flow
title: Chess classes and who calls whom
Game -> Board: owns the grid
Game -> Move: records each move
Game -> Player: two players
Board -> Piece: holds pieces on squares
Piece -> King
Piece -> Queen
Piece -> Rook
Piece -> Knight
Piece -> Pawn
note: Game asks a piece whether its shape of move is possible, then applies the rules that involve the whole board.
```

## Step 3: Who knows which rule?

The most important design decision is splitting the rules into two layers:

1. **Piece rules**: "a bishop moves diagonally and cannot jump". These depend only on the piece and the squares between start and end. Each `Piece` subclass owns its rule in `canMove`. This is plain polymorphism; adding a piece for a variant means adding one class.
2. **Game rules**: "it must be your turn", "you cannot capture your own piece", "you cannot leave your king in check", castling, en passant, promotion, checkmate. These need the whole board and the game history, so they live in `Game`.

> **Common mistake:** Putting check detection inside `King.canMove`. A king's move shape is simple; whether a move is legal depends on every enemy piece, which is the game's job.

## Step 4: Validating a move

`Game.move(from, to)` runs the same pipeline every time:

1. There is a piece on `from`, and it belongs to the player whose turn it is.
2. `to` is not occupied by one of that player's own pieces.
3. `piece.canMove(board, from, to)` is true. Sliding pieces also check that the path is clear.
4. **Try the move** on the board, then ask "is my king attacked?". If yes, undo it and reject.
5. Record the move, switch turns, then check whether the opponent is now in check, checkmate or stalemate.

Step 4 is the elegant trick. Rather than writing special rules for pins and for moving into check, simulate the move and test the one condition that matters. "Is square X attacked by colour C?" is simply: does any piece of colour C have `canMove` to X? Pawns attack diagonally, which their `canMove` already models when the target square is occupied.

## Step 5: Key code

Rows run 0 to 7 from white's side (row 0 is rank 1) and columns 0 to 7 from the a-file, so e2 to e4 is `move(1, 4, 3, 4)`.

```python
from enum import Enum

class Color(Enum):
    WHITE = "white"
    BLACK = "black"
    def other(self):
        return Color.BLACK if self is Color.WHITE else Color.WHITE

class Piece:
    symbol = "?"
    def __init__(self, color):
        self.color = color
    def can_move(self, b, r1, c1, r2, c2):
        raise NotImplementedError

class Rook(Piece):
    symbol = "R"
    def can_move(self, b, r1, c1, r2, c2):
        return (r1 == r2 or c1 == c2) and b.path_clear(r1, c1, r2, c2)

class Bishop(Piece):
    symbol = "B"
    def can_move(self, b, r1, c1, r2, c2):
        return abs(r1 - r2) == abs(c1 - c2) and b.path_clear(r1, c1, r2, c2)

class Queen(Piece):
    symbol = "Q"
    def can_move(self, b, r1, c1, r2, c2):
        line = r1 == r2 or c1 == c2 or abs(r1 - r2) == abs(c1 - c2)
        return line and b.path_clear(r1, c1, r2, c2)

class Knight(Piece):
    symbol = "N"
    def can_move(self, b, r1, c1, r2, c2):
        return abs(r1 - r2) * abs(c1 - c2) == 2

class King(Piece):
    symbol = "K"
    def can_move(self, b, r1, c1, r2, c2):
        return max(abs(r1 - r2), abs(c1 - c2)) == 1

class Pawn(Piece):
    symbol = "P"
    def can_move(self, b, r1, c1, r2, c2):
        step = 1 if self.color is Color.WHITE else -1
        start = 1 if self.color is Color.WHITE else 6
        target = b.at(r2, c2)
        if c1 == c2 and target is None:
            if r2 - r1 == step:
                return True
            return r1 == start and r2 - r1 == 2 * step and b.at(r1 + step, c1) is None
        return abs(c2 - c1) == 1 and r2 - r1 == step and target is not None

class Board:
    def __init__(self):
        self.grid = [[None] * 8 for _ in range(8)]
        back = [Rook, Knight, Bishop, Queen, King, Bishop, Knight, Rook]
        for c, cls in enumerate(back):
            self.grid[0][c], self.grid[7][c] = cls(Color.WHITE), cls(Color.BLACK)
            self.grid[1][c], self.grid[6][c] = Pawn(Color.WHITE), Pawn(Color.BLACK)

    def at(self, r, c):
        return self.grid[r][c]

    def path_clear(self, r1, c1, r2, c2):
        dr, dc = (r2 > r1) - (r2 < r1), (c2 > c1) - (c2 < c1)
        r, c = r1 + dr, c1 + dc
        while (r, c) != (r2, c2):
            if self.grid[r][c]:
                return False
            r, c = r + dr, c + dc
        return True

    def find_king(self, color):
        for r in range(8):
            for c in range(8):
                p = self.grid[r][c]
                if isinstance(p, King) and p.color is color:
                    return r, c

    def attacked(self, r, c, by):
        for pr in range(8):
            for pc in range(8):
                p = self.grid[pr][pc]
                if p and p.color is by and p.can_move(self, pr, pc, r, c):
                    return True
        return False

class Game:
    def __init__(self):
        self.board, self.turn, self.history = Board(), Color.WHITE, []

    def move(self, r1, c1, r2, c2):
        b = self.board
        piece, target = b.at(r1, c1), b.at(r2, c2)
        if piece is None or piece.color is not self.turn:
            return "not your piece"
        if target and target.color is piece.color:
            return "own piece there"
        if not piece.can_move(b, r1, c1, r2, c2):
            return "illegal move"
        b.grid[r2][c2], b.grid[r1][c1] = piece, None          # try the move
        if b.attacked(*b.find_king(self.turn), self.turn.other()):
            b.grid[r1][c1], b.grid[r2][c2] = piece, target    # undo it
            return "would leave your king in check"
        self.history.append((piece.symbol, (r1, c1), (r2, c2), target))
        self.turn = self.turn.other()
        return "ok"

g = Game()
print(g.move(1, 4, 3, 4), g.move(6, 4, 4, 4), g.move(0, 4, 2, 4))  # ok ok illegal move
```

```cpp
#include <algorithm>
#include <array>
#include <cstdlib>
#include <iostream>
#include <memory>
#include <string>
#include <utility>
using namespace std;

enum class Color { White, Black };
Color other(Color c) { return c == Color::White ? Color::Black : Color::White; }

class Board;
struct Piece {
    Color color;
    explicit Piece(Color c) : color(c) {}
    virtual ~Piece() = default;
    virtual char symbol() const = 0;
    virtual bool canMove(const Board& b, int r1, int c1, int r2, int c2) const = 0;
};

class Board {
public:
    array<array<unique_ptr<Piece>, 8>, 8> grid;
    Piece* at(int r, int c) const { return grid[r][c].get(); }
    bool pathClear(int r1, int c1, int r2, int c2) const {
        int dr = (r2 > r1) - (r2 < r1), dc = (c2 > c1) - (c2 < c1);
        for (int r = r1 + dr, c = c1 + dc; r != r2 || c != c2; r += dr, c += dc)
            if (at(r, c)) return false;
        return true;
    }
    bool attacked(int r, int c, Color by) const {
        for (int pr = 0; pr < 8; ++pr)
            for (int pc = 0; pc < 8; ++pc) {
                Piece* p = at(pr, pc);
                if (p && p->color == by && p->canMove(*this, pr, pc, r, c)) return true;
            }
        return false;
    }
};

struct Rook : Piece {
    using Piece::Piece;
    char symbol() const override { return 'R'; }
    bool canMove(const Board& b, int r1, int c1, int r2, int c2) const override {
        return (r1 == r2 || c1 == c2) && b.pathClear(r1, c1, r2, c2);
    }
};
struct Bishop : Piece {
    using Piece::Piece;
    char symbol() const override { return 'B'; }
    bool canMove(const Board& b, int r1, int c1, int r2, int c2) const override {
        return abs(r1 - r2) == abs(c1 - c2) && b.pathClear(r1, c1, r2, c2);
    }
};
struct Queen : Piece {
    using Piece::Piece;
    char symbol() const override { return 'Q'; }
    bool canMove(const Board& b, int r1, int c1, int r2, int c2) const override {
        bool line = r1 == r2 || c1 == c2 || abs(r1 - r2) == abs(c1 - c2);
        return line && b.pathClear(r1, c1, r2, c2);
    }
};
struct Knight : Piece {
    using Piece::Piece;
    char symbol() const override { return 'N'; }
    bool canMove(const Board&, int r1, int c1, int r2, int c2) const override {
        return abs(r1 - r2) * abs(c1 - c2) == 2;
    }
};
struct King : Piece {
    using Piece::Piece;
    char symbol() const override { return 'K'; }
    bool canMove(const Board&, int r1, int c1, int r2, int c2) const override {
        return max(abs(r1 - r2), abs(c1 - c2)) == 1;
    }
};
struct Pawn : Piece {
    using Piece::Piece;
    char symbol() const override { return 'P'; }
    bool canMove(const Board& b, int r1, int c1, int r2, int c2) const override {
        int step = color == Color::White ? 1 : -1, start = color == Color::White ? 1 : 6;
        Piece* target = b.at(r2, c2);
        if (c1 == c2 && !target) {
            if (r2 - r1 == step) return true;
            return r1 == start && r2 - r1 == 2 * step && !b.at(r1 + step, c1);
        }
        return abs(c2 - c1) == 1 && r2 - r1 == step && target != nullptr;
    }
};

class Game {
    Board b;
    Color turn = Color::White;
    template <typename T> void put(int r, int c, Color col) { b.grid[r][c] = make_unique<T>(col); }
    void backRow(int r, Color col) {
        put<Rook>(r, 0, col); put<Knight>(r, 1, col); put<Bishop>(r, 2, col); put<Queen>(r, 3, col);
        put<King>(r, 4, col); put<Bishop>(r, 5, col); put<Knight>(r, 6, col); put<Rook>(r, 7, col);
    }
    pair<int, int> king(Color col) const {
        for (int r = 0; r < 8; ++r)
            for (int c = 0; c < 8; ++c)
                if (Piece* p = b.at(r, c); p && p->symbol() == 'K' && p->color == col) return {r, c};
        return {-1, -1};
    }
public:
    Game() {
        backRow(0, Color::White);
        backRow(7, Color::Black);
        for (int c = 0; c < 8; ++c) { put<Pawn>(1, c, Color::White); put<Pawn>(6, c, Color::Black); }
    }
    string move(int r1, int c1, int r2, int c2) {
        Piece* p = b.at(r1, c1);
        if (!p || p->color != turn) return "not your piece";
        Piece* t = b.at(r2, c2);
        if (t && t->color == p->color) return "own piece there";
        if (!p->canMove(b, r1, c1, r2, c2)) return "illegal move";
        unique_ptr<Piece> captured = std::move(b.grid[r2][c2]);   // try the move
        b.grid[r2][c2] = std::move(b.grid[r1][c1]);
        auto [kr, kc] = king(turn);
        if (b.attacked(kr, kc, other(turn))) {                     // undo it
            b.grid[r1][c1] = std::move(b.grid[r2][c2]);
            b.grid[r2][c2] = std::move(captured);
            return "would leave your king in check";
        }
        turn = other(turn);
        return "ok";
    }
};

int main() {
    Game g;
    cout << g.move(1, 4, 3, 4) << " " << g.move(6, 4, 4, 4) << " " << g.move(0, 4, 2, 4) << "\n";
}
```

```java
enum Color {
    WHITE, BLACK;
    Color other() { return this == WHITE ? BLACK : WHITE; }
}

abstract class Piece {
    final Color color;
    Piece(Color color) { this.color = color; }
    abstract char symbol();
    abstract boolean canMove(Board b, int r1, int c1, int r2, int c2);
}

class Board {
    final Piece[][] grid = new Piece[8][8];
    Piece at(int r, int c) { return grid[r][c]; }
    boolean pathClear(int r1, int c1, int r2, int c2) {
        int dr = Integer.signum(r2 - r1), dc = Integer.signum(c2 - c1);
        for (int r = r1 + dr, c = c1 + dc; r != r2 || c != c2; r += dr, c += dc)
            if (grid[r][c] != null) return false;
        return true;
    }
    boolean attacked(int r, int c, Color by) {
        for (int pr = 0; pr < 8; pr++)
            for (int pc = 0; pc < 8; pc++) {
                Piece p = grid[pr][pc];
                if (p != null && p.color == by && p.canMove(this, pr, pc, r, c)) return true;
            }
        return false;
    }
}

class Rook extends Piece {
    Rook(Color c) { super(c); }
    char symbol() { return 'R'; }
    boolean canMove(Board b, int r1, int c1, int r2, int c2) {
        return (r1 == r2 || c1 == c2) && b.pathClear(r1, c1, r2, c2);
    }
}
class Bishop extends Piece {
    Bishop(Color c) { super(c); }
    char symbol() { return 'B'; }
    boolean canMove(Board b, int r1, int c1, int r2, int c2) {
        return Math.abs(r1 - r2) == Math.abs(c1 - c2) && b.pathClear(r1, c1, r2, c2);
    }
}
class Queen extends Piece {
    Queen(Color c) { super(c); }
    char symbol() { return 'Q'; }
    boolean canMove(Board b, int r1, int c1, int r2, int c2) {
        boolean line = r1 == r2 || c1 == c2 || Math.abs(r1 - r2) == Math.abs(c1 - c2);
        return line && b.pathClear(r1, c1, r2, c2);
    }
}
class Knight extends Piece {
    Knight(Color c) { super(c); }
    char symbol() { return 'N'; }
    boolean canMove(Board b, int r1, int c1, int r2, int c2) {
        return Math.abs(r1 - r2) * Math.abs(c1 - c2) == 2;
    }
}
class King extends Piece {
    King(Color c) { super(c); }
    char symbol() { return 'K'; }
    boolean canMove(Board b, int r1, int c1, int r2, int c2) {
        return Math.max(Math.abs(r1 - r2), Math.abs(c1 - c2)) == 1;
    }
}
class Pawn extends Piece {
    Pawn(Color c) { super(c); }
    char symbol() { return 'P'; }
    boolean canMove(Board b, int r1, int c1, int r2, int c2) {
        int step = color == Color.WHITE ? 1 : -1, start = color == Color.WHITE ? 1 : 6;
        Piece target = b.at(r2, c2);
        if (c1 == c2 && target == null) {
            if (r2 - r1 == step) return true;
            return r1 == start && r2 - r1 == 2 * step && b.at(r1 + step, c1) == null;
        }
        return Math.abs(c2 - c1) == 1 && r2 - r1 == step && target != null;
    }
}

public class Game {
    final Board b = new Board();
    Color turn = Color.WHITE;

    Game() {
        for (Color col : Color.values()) {
            int back = col == Color.WHITE ? 0 : 7, pawns = col == Color.WHITE ? 1 : 6;
            Piece[] row = { new Rook(col), new Knight(col), new Bishop(col), new Queen(col),
                            new King(col), new Bishop(col), new Knight(col), new Rook(col) };
            for (int c = 0; c < 8; c++) { b.grid[back][c] = row[c]; b.grid[pawns][c] = new Pawn(col); }
        }
    }

    int[] king(Color col) {
        for (int r = 0; r < 8; r++)
            for (int c = 0; c < 8; c++)
                if (b.grid[r][c] instanceof King k && k.color == col) return new int[] { r, c };
        throw new IllegalStateException("no king");
    }

    String move(int r1, int c1, int r2, int c2) {
        Piece p = b.at(r1, c1), t = b.at(r2, c2);
        if (p == null || p.color != turn) return "not your piece";
        if (t != null && t.color == p.color) return "own piece there";
        if (!p.canMove(b, r1, c1, r2, c2)) return "illegal move";
        b.grid[r2][c2] = p; b.grid[r1][c1] = null;                  // try the move
        int[] k = king(turn);
        if (b.attacked(k[0], k[1], turn.other())) {
            b.grid[r1][c1] = p; b.grid[r2][c2] = t;                 // undo it
            return "would leave your king in check";
        }
        turn = turn.other();
        return "ok";
    }

    public static void main(String[] args) {
        Game g = new Game();
        System.out.println(g.move(1, 4, 3, 4) + " " + g.move(6, 4, 4, 4) + " " + g.move(0, 4, 2, 4));
    }
}
```

```javascript
const WHITE = 'white', BLACK = 'black';
const other = c => (c === WHITE ? BLACK : WHITE);

class Piece {
  constructor(color) { this.color = color; }
  canMove() { throw new Error('override me'); }
}
class Rook extends Piece {
  get symbol() { return 'R'; }
  canMove(b, r1, c1, r2, c2) { return (r1 === r2 || c1 === c2) && b.pathClear(r1, c1, r2, c2); }
}
class Bishop extends Piece {
  get symbol() { return 'B'; }
  canMove(b, r1, c1, r2, c2) { return Math.abs(r1 - r2) === Math.abs(c1 - c2) && b.pathClear(r1, c1, r2, c2); }
}
class Queen extends Piece {
  get symbol() { return 'Q'; }
  canMove(b, r1, c1, r2, c2) {
    const line = r1 === r2 || c1 === c2 || Math.abs(r1 - r2) === Math.abs(c1 - c2);
    return line && b.pathClear(r1, c1, r2, c2);
  }
}
class Knight extends Piece {
  get symbol() { return 'N'; }
  canMove(b, r1, c1, r2, c2) { return Math.abs(r1 - r2) * Math.abs(c1 - c2) === 2; }
}
class King extends Piece {
  get symbol() { return 'K'; }
  canMove(b, r1, c1, r2, c2) { return Math.max(Math.abs(r1 - r2), Math.abs(c1 - c2)) === 1; }
}
class Pawn extends Piece {
  get symbol() { return 'P'; }
  canMove(b, r1, c1, r2, c2) {
    const step = this.color === WHITE ? 1 : -1, start = this.color === WHITE ? 1 : 6;
    const target = b.at(r2, c2);
    if (c1 === c2 && target === null) {
      if (r2 - r1 === step) return true;
      return r1 === start && r2 - r1 === 2 * step && b.at(r1 + step, c1) === null;
    }
    return Math.abs(c2 - c1) === 1 && r2 - r1 === step && target !== null;
  }
}

class Board {
  constructor() {
    this.grid = Array.from({ length: 8 }, () => Array(8).fill(null));
    const back = [Rook, Knight, Bishop, Queen, King, Bishop, Knight, Rook];
    back.forEach((P, c) => {
      this.grid[0][c] = new P(WHITE); this.grid[7][c] = new P(BLACK);
      this.grid[1][c] = new Pawn(WHITE); this.grid[6][c] = new Pawn(BLACK);
    });
  }
  at(r, c) { return this.grid[r][c]; }
  pathClear(r1, c1, r2, c2) {
    const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
    for (let r = r1 + dr, c = c1 + dc; r !== r2 || c !== c2; r += dr, c += dc)
      if (this.grid[r][c]) return false;
    return true;
  }
  findKing(color) {
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) {
        const p = this.grid[r][c];
        if (p instanceof King && p.color === color) return [r, c];
      }
  }
  attacked(r, c, by) {
    for (let pr = 0; pr < 8; pr++)
      for (let pc = 0; pc < 8; pc++) {
        const p = this.grid[pr][pc];
        if (p && p.color === by && p.canMove(this, pr, pc, r, c)) return true;
      }
    return false;
  }
}

class Game {
  constructor() { this.board = new Board(); this.turn = WHITE; this.history = []; }
  move(r1, c1, r2, c2) {
    const b = this.board, piece = b.at(r1, c1), target = b.at(r2, c2);
    if (!piece || piece.color !== this.turn) return 'not your piece';
    if (target && target.color === piece.color) return 'own piece there';
    if (!piece.canMove(b, r1, c1, r2, c2)) return 'illegal move';
    b.grid[r2][c2] = piece; b.grid[r1][c1] = null;              // try the move
    const [kr, kc] = b.findKing(this.turn);
    if (b.attacked(kr, kc, other(this.turn))) {
      b.grid[r1][c1] = piece; b.grid[r2][c2] = target;          // undo it
      return 'would leave your king in check';
    }
    this.history.push({ piece: piece.symbol, from: [r1, c1], to: [r2, c2], captured: target });
    this.turn = other(this.turn);
    return 'ok';
  }
}

const g = new Game();
console.log(g.move(1, 4, 3, 4), g.move(6, 4, 4, 4), g.move(0, 4, 2, 4)); // ok ok illegal move
```

Notice that `Game.move` never asks "is this a bishop?". Each piece answers for itself, and the king-safety rule covers pins, moving into check and discovered checks in one place.

## Step 6: Check, checkmate and stalemate

After a move, look at the player who must move next:

- **Check**: their king's square is attacked.
- **Checkmate**: in check, and **no** legal move exists for any of their pieces.
- **Stalemate**: not in check, and no legal move exists. The game is a draw.

"No legal move exists" reuses the pipeline: for every piece of that colour and every target square, try the move and see whether it is legal. That is at most 16 pieces × 64 squares, about a thousand cheap checks, which is fine for a two-player game. A chess engine would generate moves per piece instead of testing every square, but that is beyond an LLD round.

## Step 7: Special moves

Design for these even if you do not code them all:

- **Castling**: the king moves two squares toward a rook, and the rook jumps over. Legal only if neither piece has moved, the squares between are empty, and the king is not in check, does not pass through an attacked square and does not land on one. This needs a `hasMoved` flag on pieces, so add it to `Piece`.
- **En passant**: a pawn that just moved two squares can be captured as if it had moved one, but only on the very next move. This needs the last move, which the `Move` history provides.
- **Promotion**: a pawn reaching the last row becomes a queen, rook, bishop or knight of the player's choice. The `Move` records the chosen piece.

Represent each special move as a flag or subclass on `Move` (`CastleMove`, `EnPassantMove`, `PromotionMove`) so that applying and undoing it are each in one place.

## Step 8: Undo and history

Make `Move` a full record: piece, from, to, captured piece, flags, and the previous "has moved" state. Applying a move and undoing it then become two methods on the move: the **Command pattern**. Undo pops the last move and reverses it. History also produces standard algebraic notation (`e4`, `Nf3`, `O-O`) and lets you detect draws by threefold repetition by hashing board positions.

## Step 9: Players, clocks and online play

- `Player` holds a name, colour and a `Clock` with remaining time and increment. The game starts the mover's clock and stops it after each move; a clock reaching zero ends the game.
- For online play, the server owns the `Game` and validates every move; clients only send move requests and render state. Never trust the client to validate.
- Observers (spectators, UI) subscribe to game events such as `MoveMade` and `GameOver`: the **Observer pattern**.

## Interview questions

**Q:** Why give each piece its own class instead of a switch on piece type?

Each piece's movement rule lives in one place and the game code calls `canMove` without knowing the type. Adding a piece for a variant means adding one class, not editing every switch, which follows the open/closed principle.

**Q:** How do you stop a player from moving into check?

Apply the move tentatively, check whether any enemy piece can reach the mover's king, and undo the move if so. This single test also covers pinned pieces and discovered checks.

**Q:** How do you detect checkmate?

The side to move is in check, and trying every move for every one of its pieces finds no legal one. If there is no legal move and they are not in check, it is stalemate.

**Q:** Where would you put castling logic?

In the game layer, since it involves two pieces, the move history and attacked squares. Pieces need a `hasMoved` flag, and a `CastleMove` knows how to apply and undo moving both the king and the rook.

**Q:** How would you implement undo?

Store each move as a command object with everything needed to reverse it: from, to, captured piece, special flags and previous piece state. Undo pops the last move and calls its reverse method.

**Q:** How would you support online play safely?

The server holds the authoritative game state and validates every move with the same pipeline; clients send move requests and render the state the server returns. Clocks are also run by the server to prevent cheating.

## Further reading

- [FIDE Laws of Chess](https://handbook.fide.com/chapter/E012023)
- [Refactoring.Guru: Command pattern](https://refactoring.guru/design-patterns/command)
- [Chess Programming Wiki: Move generation](https://www.chessprogramming.org/Move_Generation)
