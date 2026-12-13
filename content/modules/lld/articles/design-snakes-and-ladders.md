---
title: Design snakes and ladders
summary: Design a snakes and ladders game with a board of jumps, a pluggable dice, a turn queue and clear win rules, then extend it to several dice, custom boards and an online version.
level: beginner
minutes: 12
---
Snakes and ladders is a common warm-up LLD question, often given to check that you can keep a small design clean before moving to harder ones. The rules take a minute to explain, so the interview is about modelling: where the snakes and ladders live, how turns rotate, how to make the dice testable and what to do when a roll overshoots 100. After this article you can draw the classes, write the game loop in four languages, and extend it on request.

## Step 1: Clarify requirements

- *Board?* 100 squares in the classic game; make the size configurable. Snakes move a player down, ladders move them up.
- *Players?* Two or more, taking turns in a fixed order.
- *Dice?* One six-sided die. Ask whether a six gives an extra turn, and whether three sixes in a row cancel the turn. Design so these are rules you can switch on.
- *Winning?* First to land exactly on the last square wins. Ask what happens on an overshoot: the usual rule is that the player stays put.
- *More than one winner?* Some versions keep playing until only one player is left, to rank everyone.

**Non-functional:** the game must be testable with a fixed sequence of rolls, and new rules or board layouts should not need changes to the game loop.

## Step 2: Entities

| Entity | Responsibility |
|---|---|
| `Board` | Size, and a map from a square to where it jumps (snakes and ladders together) |
| `Jump` | Start and end; a snake if end < start, a ladder if end > start |
| `Dice` (interface) | `roll()`; `RandomDice` for play, `FixedDice` for tests |
| `Player` | Name and current square |
| `Game` | Board, dice, a queue of players, the rules and the winner |

## Step 3: One map for snakes and ladders

A snake and a ladder do the same thing: "if you land on square *s*, move to square *e*". Storing both in one map from start square to end square keeps the move logic to a single lookup, and the board can check at setup time that no two jumps start on the same square, that no jump starts on the last square, and that jumps do not form a loop.

```flow
title: One turn
Roll dice -> New square: position plus roll
New square -> Overshoot check: past the last square?
Overshoot check -> Stay put: yes
Overshoot check -> Jump lookup: no
Jump lookup -> Final square: follow snake or ladder if any
Final square -> Win check: on the last square?
Win check -> Next player: no, rotate the queue
note: Each step is a small method, so a new rule replaces one step without touching the others.
```

## Step 4: Turns and the dice

Keep players in a **queue**: take the front player, play their turn, and put them at the back unless they have won. This makes "extra turn on a six" easy: put them back at the front instead.

The dice is an interface. `RandomDice` uses a random number generator; `FixedDice` returns a list of rolls in order. Tests can then replay an exact game and check where each player ends. Passing the dice into the `Game` constructor is **dependency injection**, and it is the single most useful testing habit to show in an LLD round.

## Step 5: Key code

```python
import random
from collections import deque

class Board:
    def __init__(self, size, jumps):
        for start, end in jumps.items():
            if not (1 < start < size and 1 <= end <= size) or start == end:
                raise ValueError(f"bad jump {start}->{end}")
        if any(end in jumps for end in jumps.values()):
            raise ValueError("a jump may not end where another starts")
        self.size, self.jumps = size, jumps

    def destination(self, square):
        return self.jumps.get(square, square)

class RandomDice:
    def __init__(self, faces=6):
        self.faces = faces
    def roll(self):
        return random.randint(1, self.faces)

class FixedDice:
    def __init__(self, rolls):
        self.rolls = iter(rolls)
    def roll(self):
        return next(self.rolls)

class Player:
    def __init__(self, name):
        self.name, self.square = name, 0

class Game:
    def __init__(self, board, dice, names):
        self.board, self.dice = board, dice
        self.queue = deque(Player(n) for n in names)
        self.winner = None

    def play_turn(self):
        p = self.queue.popleft()
        roll = self.dice.roll()
        target = p.square + roll
        if target <= self.board.size:            # overshoot: stay put
            p.square = self.board.destination(target)
        line = f"{p.name} rolls {roll} -> {p.square}"
        if p.square == self.board.size:
            self.winner = p
        else:
            self.queue.append(p)
        return line

    def play(self, max_turns=1000):
        while not self.winner and max_turns:
            print(self.play_turn())
            max_turns -= 1
        return self.winner.name if self.winner else None

board = Board(30, {3: 22, 5: 8, 11: 26, 17: 4, 19: 7, 27: 1, 21: 9})
game = Game(board, FixedDice([2, 3, 5, 6, 4, 6, 3, 2, 5, 2]), ["Asha", "Ravi"])
print("winner:", game.play())
```

```cpp
#include <deque>
#include <iostream>
#include <map>
#include <memory>
#include <random>
#include <stdexcept>
#include <string>
#include <vector>
using namespace std;

class Board {
public:
    int size;
    map<int, int> jumps;
    Board(int s, map<int, int> j) : size(s), jumps(std::move(j)) {
        for (auto [start, end] : jumps) {
            if (start <= 1 || start >= size || end < 1 || end > size || start == end)
                throw invalid_argument("bad jump");
            if (jumps.count(end)) throw invalid_argument("a jump may not end where another starts");
        }
    }
    int destination(int sq) const { auto it = jumps.find(sq); return it == jumps.end() ? sq : it->second; }
};

struct Dice { virtual ~Dice() = default; virtual int roll() = 0; };
struct RandomDice : Dice {
    mt19937 rng{random_device{}()};
    int roll() override { return uniform_int_distribution<int>(1, 6)(rng); }
};
struct FixedDice : Dice {
    vector<int> rolls; size_t i = 0;
    explicit FixedDice(vector<int> r) : rolls(std::move(r)) {}
    int roll() override { return rolls.at(i++); }
};

struct Player { string name; int square = 0; };

class Game {
    const Board& board;
    Dice& dice;
    deque<Player> queue;
public:
    string winner;
    Game(const Board& b, Dice& d, const vector<string>& names) : board(b), dice(d) {
        for (auto& n : names) queue.push_back({n});
    }
    void playTurn() {
        Player p = queue.front();
        queue.pop_front();
        int roll = dice.roll(), target = p.square + roll;
        if (target <= board.size) p.square = board.destination(target);   // overshoot: stay put
        cout << p.name << " rolls " << roll << " -> " << p.square << "\n";
        if (p.square == board.size) winner = p.name;
        else queue.push_back(p);
    }
    string play(int maxTurns = 1000) {
        while (winner.empty() && maxTurns--) playTurn();
        return winner;
    }
};

int main() {
    Board board(30, {{3, 22}, {5, 8}, {11, 26}, {17, 4}, {19, 7}, {27, 1}, {21, 9}});
    FixedDice dice({2, 3, 5, 6, 4, 6, 3, 2, 5, 2});
    Game game(board, dice, {"Asha", "Ravi"});
    string winner = game.play();
    cout << "winner: " << winner << "\n";
}
```

```java
import java.util.*;

class Board {
    final int size; final Map<Integer, Integer> jumps;
    Board(int size, Map<Integer, Integer> jumps) {
        for (var e : jumps.entrySet()) {
            int s = e.getKey(), t = e.getValue();
            if (s <= 1 || s >= size || t < 1 || t > size || s == t) throw new IllegalArgumentException("bad jump");
            if (jumps.containsKey(t)) throw new IllegalArgumentException("a jump may not end where another starts");
        }
        this.size = size; this.jumps = Map.copyOf(jumps);
    }
    int destination(int sq) { return jumps.getOrDefault(sq, sq); }
}

interface Dice { int roll(); }
class RandomDice implements Dice {
    private final Random rng = new Random();
    public int roll() { return rng.nextInt(6) + 1; }
}
class FixedDice implements Dice {
    private final Iterator<Integer> it;
    FixedDice(List<Integer> rolls) { it = rolls.iterator(); }
    public int roll() { return it.next(); }
}

class Player {
    final String name; int square;
    Player(String name) { this.name = name; }
}

public class Game {
    private final Board board; private final Dice dice;
    private final Deque<Player> queue = new ArrayDeque<>();
    Player winner;

    Game(Board board, Dice dice, List<String> names) {
        this.board = board; this.dice = dice;
        names.forEach(n -> queue.add(new Player(n)));
    }

    void playTurn() {
        Player p = queue.poll();
        int roll = dice.roll(), target = p.square + roll;
        if (target <= board.size) p.square = board.destination(target);   // overshoot: stay put
        System.out.println(p.name + " rolls " + roll + " -> " + p.square);
        if (p.square == board.size) winner = p; else queue.add(p);
    }

    String play(int maxTurns) {
        while (winner == null && maxTurns-- > 0) playTurn();
        return winner == null ? null : winner.name;
    }

    public static void main(String[] args) {
        Board board = new Board(30, Map.of(3, 22, 5, 8, 11, 26, 17, 4, 19, 7, 27, 1, 21, 9));
        Game game = new Game(board, new FixedDice(List.of(2, 3, 5, 6, 4, 6, 3, 2, 5, 2)), List.of("Asha", "Ravi"));
        System.out.println("winner: " + game.play(1000));
    }
}
```

```javascript
class Board {
  constructor(size, jumps) {
    for (const [s, t] of jumps) {
      if (s <= 1 || s >= size || t < 1 || t > size || s === t) throw new Error(`bad jump ${s}->${t}`);
      if (jumps.has(t)) throw new Error('a jump may not end where another starts');
    }
    this.size = size; this.jumps = jumps;
  }
  destination(sq) { return this.jumps.get(sq) ?? sq; }
}

class RandomDice { roll() { return 1 + Math.floor(Math.random() * 6); } }
class FixedDice {
  constructor(rolls) { this.rolls = [...rolls]; }
  roll() { return this.rolls.shift(); }
}

class Game {
  constructor(board, dice, names) {
    this.board = board; this.dice = dice;
    this.queue = names.map(name => ({ name, square: 0 }));
    this.winner = null;
  }
  playTurn() {
    const p = this.queue.shift();
    const roll = this.dice.roll(), target = p.square + roll;
    if (target <= this.board.size) p.square = this.board.destination(target); // overshoot: stay put
    console.log(`${p.name} rolls ${roll} -> ${p.square}`);
    if (p.square === this.board.size) this.winner = p; else this.queue.push(p);
  }
  play(maxTurns = 1000) {
    while (!this.winner && maxTurns--) this.playTurn();
    return this.winner?.name ?? null;
  }
}

const board = new Board(30, new Map([[3, 22], [5, 8], [11, 26], [17, 4], [19, 7], [27, 1], [21, 9]]));
const game = new Game(board, new FixedDice([2, 3, 5, 6, 4, 6, 3, 2, 5, 2]), ['Asha', 'Ravi']);
console.log('winner:', game.play());
```

With the fixed rolls every language prints the same game, which is exactly what a unit test would check.

## Step 6: Adding rules without touching the loop

Interviewers love "now add this rule". Keep the turn as a pipeline of small steps so each rule changes one step:

- **Extra turn on six**: after the move, if the roll was 6, put the player back at the *front* of the queue.
- **Three sixes cancel the turn**: count consecutive sixes per player; on the third, undo this turn's moves.
- **Several dice**: the `Dice` interface returns a total, so `MultiDice(count)` just adds rolls.
- **Exact finish not required**: change the overshoot step to move to the last square.
- **Rank every player**: keep playing after a win, appending winners to a `rankings` list until one player is left.

If the rule list grows, turn each rule into an object with a hook such as `afterRoll` or `afterMove`, and let the game run them in order. That is a small **Chain of Responsibility**, and it means a new house rule is a new class.

## Step 7: Online version

- The server owns the `Game`. Clients send "roll" for their own turn, and the server rolls, so nobody can fake a six.
- The server broadcasts each turn's result to everyone in the room, using WebSockets.
- Each game has an id; a `GameManager` maps ids to games and removes them when finished or idle.
- Save the seed of the random generator with the game so a disputed game can be replayed exactly.

## Interview questions

**Q:** Why store snakes and ladders in one map?

Both move a player from one square to another, so a single lookup from start to end handles both. The difference is only whether the end is lower or higher, which matters for display, not for the rules.

**Q:** How do you make the game testable when dice are random?

Make the dice an interface and pass it into the game. Tests use a fixed dice that returns a known sequence and check the final positions; production uses a random one.

**Q:** How do you manage turns, including an extra turn on a six?

Keep players in a queue. Take the front player, play the turn, and add them to the back, or back to the front for an extra turn, or not at all if they have won.

**Q:** What checks should the board run at setup?

No jump starts on the first or last square, no two jumps share a start, a jump does not end where another starts, and every square number is inside the board.

**Q:** What happens if a roll takes a player past the last square?

Under the common rule they stay where they are. Make this one step in the turn so it can be swapped for "move to the end" or "bounce back" if the interviewer changes the rule.

**Q:** How would you make it an online multiplayer game?

The server keeps the authoritative game, rolls the dice itself and checks it is the caller's turn, then broadcasts results to every player in the game room over WebSockets.

## Further reading

- [Wikipedia: Snakes and ladders](https://en.wikipedia.org/wiki/Snakes_and_ladders)
- [Refactoring.Guru: Chain of Responsibility](https://refactoring.guru/design-patterns/chain-of-responsibility)
- [Martin Fowler: Inversion of Control Containers and the Dependency Injection pattern](https://martinfowler.com/articles/injection.html)
