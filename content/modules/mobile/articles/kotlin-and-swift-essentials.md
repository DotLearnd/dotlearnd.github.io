---
title: Kotlin and Swift essentials for interviews
summary: The language features Android and iOS interviews test - null safety and optionals, value and reference types, data classes and structs, sealed classes and enums with associated values, closures and lambdas, extensions, coroutines and async/await, and memory management with ARC and retain cycles.
level: beginner
minutes: 16
---
Mobile interviews often start with language questions before any app design. Android teams use Kotlin; iOS teams use Swift. The two languages were designed around the same time with similar goals, so learning them side by side is efficient: most ideas have a direct match. This lesson compares the features interviewers ask about most, with short examples in both languages.

## Variables and type inference

Both languages separate values that can change from values that cannot, and both infer types.

```kotlin
val name = "Asha"      // read-only reference, type String inferred
var count = 0          // can be reassigned
val price: Double = 9.5
```

```swift
let name = "Asha"      // constant
var count = 0          // variable
let price: Double = 9.5
```

Prefer `val` in Kotlin and `let` in Swift by default. Code with fewer mutable variables is easier to reason about, especially once concurrency is involved.

## Null safety and optionals

The biggest shared idea is that "no value" is part of the type. A plain `String` can never be null; a `String?` might be.

```kotlin
val nickname: String? = null
val length = nickname?.length ?: 0      // safe call plus Elvis default
val sure = nickname!!.length            // throws if null: avoid
nickname?.let { println("Hi $it") }     // runs only when not null
```

```swift
let nickname: String? = nil
let length = nickname?.count ?? 0       // optional chaining plus nil-coalescing
if let nick = nickname { print("Hi \(nick)") }
guard let nick = nickname else { return } // early exit when nil
```

Interviewers often ask what `!!` (Kotlin) or `!` (Swift force unwrap) does. Both crash when the value is missing. Use them only when a nil value is truly a programming error, and prefer safe unwrapping elsewhere.

## Value types and reference types

This difference matters most in Swift.

- **Swift structs and enums are value types.** Assigning or passing them copies the value (Swift optimises copies with copy-on-write for collections). Arrays, dictionaries and strings in Swift are structs.
- **Swift classes are reference types.** Assigning shares the same object.
- **Kotlin classes are reference types**, like Java. Kotlin's `data class` gives value-like equality, but assignment still shares the reference.

```swift
struct Point { var x: Int; var y: Int }
var a = Point(x: 1, y: 2)
var b = a
b.x = 10
print(a.x)  // 1: b is a copy
```

SwiftUI and much of Apple's guidance prefer structs for models because copies avoid unexpected shared changes.

## Data classes and structs

```kotlin
data class User(val id: String, val name: String)

val u1 = User("1", "Asha")
val u2 = u1.copy(name = "Asha K")   // new object with one field changed
println(u1 == User("1", "Asha"))    // true: compares fields
```

A Kotlin `data class` generates `equals`, `hashCode`, `toString`, `copy` and destructuring. In Swift, a struct gets a memberwise initialiser for free, and conforming to `Equatable` and `Hashable` makes the compiler generate comparison and hashing when all properties support them.

```swift
struct User: Equatable, Hashable {
    let id: String
    var name: String
}
```

## Sealed classes and enums with associated values

Both languages model "one of a fixed set of cases" well, which is ideal for screen state.

```kotlin
sealed interface UiState {
    object Loading : UiState
    data class Success(val items: List<String>) : UiState
    data class Error(val message: String) : UiState
}

fun render(state: UiState): String = when (state) {
    UiState.Loading -> "Loading"
    is UiState.Success -> "${state.items.size} items"
    is UiState.Error -> "Error: ${state.message}"
}
```

```swift
enum UiState {
    case loading
    case success([String])
    case error(String)
}

func render(_ state: UiState) -> String {
    switch state {
    case .loading: return "Loading"
    case .success(let items): return "\(items.count) items"
    case .error(let message): return "Error: \(message)"
    }
}
```

When `when` or `switch` covers every case, the compiler checks it is exhaustive, so adding a new case forces you to handle it everywhere.

## Functions, lambdas and closures

Both languages treat functions as values and offer concise syntax for passing them.

```kotlin
val names = listOf("Ravi", "Asha", "Meera")
val short = names.filter { it.length <= 4 }.map { it.uppercase() }
```

```swift
let names = ["Ravi", "Asha", "Meera"]
let short = names.filter { $0.count <= 4 }.map { $0.uppercased() }
```

In Swift, a closure passed to a function that stores it for later (for example, a network callback) is marked `@escaping`. That matters for memory management, covered below.

## Extensions

Both languages let you add methods to existing types without subclassing.

```kotlin
fun String.isValidEmail(): Boolean = contains("@") && contains(".")
```

```swift
extension String {
    var isValidEmail: Bool { contains("@") && contains(".") }
}
```

(Real email validation is more involved; this is just to show the syntax.) Swift extensions are also commonly used to add protocol conformance, keeping code organised.

## Interfaces and protocols

Kotlin interfaces and Swift protocols define contracts. Swift leans heavily on "protocol-oriented programming": protocols with default implementations in extensions, used with structs. Kotlin interfaces can also have default method bodies. Both support generics constrained by these contracts.

## Concurrency: coroutines and async/await

**Kotlin coroutines** are lightweight tasks managed by the runtime. A `suspend` function can pause without blocking a thread. On Android you launch them in a scope tied to a lifecycle, such as `viewModelScope`, so work is cancelled when the screen goes away.

```kotlin
class ProfileViewModel(private val repo: Repo) : ViewModel() {
    fun load() = viewModelScope.launch {
        val user = withContext(Dispatchers.IO) { repo.fetchUser() }
        // back on the main thread here: safe to update UI state
    }
}
```

**Swift concurrency** uses `async` and `await`, `Task`, and actors. `@MainActor` marks code that must run on the main thread, such as UI updates. Actors protect their own state from data races.

```swift
@MainActor
final class ProfileModel: ObservableObject {
    @Published var name = ""
    func load() async {
        do { name = try await api.fetchUser().name }
        catch { name = "Unavailable" }
    }
}
```

The shared lesson: never block the main thread with network or disk work, and tie background work to a lifecycle so it stops when no longer needed.

## Memory management: GC versus ARC

- **Kotlin on Android** runs on a garbage-collected runtime. You still leak memory by holding references too long, for example keeping an Activity in a static field or a long-lived callback.
- **Swift uses ARC** (automatic reference counting). Each strong reference increases a count; when it reaches zero the object is freed immediately. ARC cannot free objects that reference each other in a cycle.

The classic interview example is a closure that captures `self` strongly while `self` holds the closure:

```swift
final class Downloader {
    var onDone: (() -> Void)?
    var status = ""
    func start() {
        onDone = { [weak self] in
            self?.status = "done"   // weak capture breaks the cycle
        }
    }
}
```

Use `weak` when the reference can become nil and `unowned` only when you are sure the other object lives at least as long. Delegates are usually declared `weak` for the same reason.

## Interview questions

1. **What is the difference between `val`/`var` and `let`/`var`?** Read-only versus reassignable; prefer the read-only form by default.
2. **How do Kotlin and Swift prevent null pointer errors?** Nullability is in the type; you must unwrap with safe calls, `let`, `if let`, `guard let` or defaults before use.
3. **What is the difference between a struct and a class in Swift?** Structs are value types copied on assignment; classes are reference types shared on assignment and support inheritance.
4. **When would you use a sealed class or an enum with associated values?** For a fixed set of states such as loading, success and error, with exhaustive checks by the compiler.
5. **What is a retain cycle and how do you fix it?** Two objects hold strong references to each other so ARC never frees them; break it with `weak` or `unowned`, often in closure capture lists.
6. **Why use `viewModelScope` or `@MainActor`?** To tie background work to a lifecycle and to ensure UI updates run on the main thread.

## Further reading

- [Kotlin docs: basic syntax](https://kotlinlang.org/docs/basic-syntax.html) - the official tour of the language.
- [The Swift Programming Language](https://docs.swift.org/swift-book/documentation/the-swift-programming-language/) - Apple's official book on Swift.
