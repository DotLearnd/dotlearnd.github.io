---
title: Android fundamentals: Kotlin, components and the lifecycle
summary: The Kotlin features interviewers expect, the four app components, the activity and fragment lifecycles, intents, services and background work, and the basics of Jetpack Compose.
level: beginner
minutes: 16
---
Android interviews, whether at a product startup or a large company, return to the same core: can you write idiomatic Kotlin, do you understand what the system does to your screens when the user rotates the phone or takes a call, and do you know which component to use for which job? After this article you will be able to answer the classic lifecycle questions, explain intents and services, choose between a service and WorkManager, and write a small screen in Jetpack Compose.

## Kotlin essentials for interviews

Kotlin has been Google's preferred language for Android since 2019. You do not need every feature, but these come up constantly.

**`val` and `var`.** `val` is a read-only reference; `var` can be reassigned. Prefer `val`.

**Null safety.** Types are non-null by default. A `String?` may be null, and the compiler forces you to deal with it:

```kotlin
val name: String? = intent.getStringExtra("name")

val length = name?.length          // safe call: null if name is null
val display = name ?: "Guest"      // Elvis operator: fallback value
name?.let { greet(it) }            // run only when not null
val forced = name!!.length         // throws NullPointerException if null: avoid
```

**Data classes** generate `equals`, `hashCode`, `toString` and `copy` from the constructor properties, perfect for models and UI state:

```kotlin
data class User(val id: Long, val name: String, val isPro: Boolean = false)

val u = User(1, "Kavya")
val upgraded = u.copy(isPro = true)   // new object, u is unchanged
```

**Sealed classes and `when`.** A sealed hierarchy lists every possible subtype, so `when` can check exhaustively, which is how many apps model screen state:

```kotlin
sealed interface UiState {
    data object Loading : UiState
    data class Success(val items: List<String>) : UiState
    data class Error(val message: String) : UiState
}

fun render(state: UiState) = when (state) {
    UiState.Loading -> showSpinner()
    is UiState.Success -> showList(state.items)   // smart cast
    is UiState.Error -> showError(state.message)
}   // no else needed: the compiler knows every case
```

**Other favourites:** extension functions (`fun String.isEmail(): Boolean`), default and named arguments instead of overloads, `object` for singletons, `companion object` for class-level members, `lateinit var` (a non-null property assigned later, common for views and injected fields) versus `by lazy` (computed once on first access).

**Coroutines** are Kotlin's tool for asynchronous code. A `suspend` function can pause without blocking its thread. You start coroutines in a scope tied to a lifecycle, so they are cancelled automatically:

```kotlin
class ProfileViewModel(private val repo: UserRepository) : ViewModel() {
    private val _state = MutableStateFlow<UiState>(UiState.Loading)
    val state: StateFlow<UiState> = _state

    fun load(id: Long) {
        viewModelScope.launch {                       // cancelled when the ViewModel is cleared
            _state.value = try {
                val user = withContext(Dispatchers.IO) { repo.fetch(id) }   // off the main thread
                UiState.Success(listOf(user.name))
            } catch (e: IOException) {
                UiState.Error("Network problem")
            }
        }
    }
}
```

`Dispatchers.Main` is for UI work, `Dispatchers.IO` for disk and network, `Dispatchers.Default` for CPU-heavy work. `launch` fires and forgets; `async` returns a `Deferred` you can `await`. `StateFlow` holds the latest value and lets the UI observe it.

## The four app components

An Android app is built from components that the system can start independently. Each is declared in `AndroidManifest.xml`.

| Component | Purpose | Example |
|---|---|---|
| **Activity** | A single screen with a UI, an entry point for user interaction | Login screen |
| **Service** | Work without a UI, which may outlive the screen | Music playback |
| **BroadcastReceiver** | Reacts to system-wide or app events | Boot completed, battery low |
| **ContentProvider** | Shares structured data with other apps through a URI | Contacts, a shared file provider |

Fragments are not a component the system starts; they are reusable pieces of UI hosted inside an activity.

## The activity lifecycle

The system, not your code, decides when an activity is created, shown, hidden and destroyed. It tells you through callbacks.

```flow
title: Activity lifecycle
Launch -> onCreate -> onStart -> onResume -> Running
Running -> onPause: another activity partly covers it
onPause -> onResume: user returns
onPause -> onStop: no longer visible
onStop -> onRestart -> onStart: user navigates back
onStop -> onDestroy: finished, or destroyed for a config change
note: The process can also be killed while stopped, without any further callback.
```

| Callback | What it means | Typical work |
|---|---|---|
| `onCreate` | Created | Set the content view, create the ViewModel, restore saved state |
| `onStart` | Becoming visible | Start observing data that drives the UI |
| `onResume` | In the foreground, receiving input | Start camera preview, animations |
| `onPause` | Losing focus (a dialog-style activity or multi-window) | Pause things that need focus; keep it fast |
| `onStop` | No longer visible | Release heavy resources, save drafts |
| `onDestroy` | Being destroyed | Final cleanup |

Two scenarios are asked again and again.

**Activity A starts activity B.** The order is: A `onPause`, B `onCreate`, B `onStart`, B `onResume`, then A `onStop`. A is paused first, B comes up, and only when B fully covers A is A stopped. That is why `onPause` must be quick: B cannot appear until it returns.

**The user rotates the phone.** A configuration change (rotation, language, dark mode, window resize) destroys and recreates the activity by default: `onPause`, `onStop`, `onDestroy`, then a fresh `onCreate`, `onStart`, `onResume`. Any data held in the activity's fields is lost. Two tools fix that:

- A **ViewModel** survives configuration changes, so loaded data and in-flight work carry over to the new activity instance.
- **Saved instance state** (`onSaveInstanceState`, or `SavedStateHandle` in a ViewModel) survives configuration changes *and* process death, but is for small data such as an id or a scroll position, not large lists.

> **Common mistake:** Holding a reference to an Activity or View inside a ViewModel. The ViewModel outlives the activity, so the old activity leaks. A ViewModel should expose state; the UI observes it.

**Process death.** When your app is in the background, the system may kill its process to free memory, without calling `onDestroy`. When the user returns, Android recreates the activity with the saved instance state, but your ViewModel and in-memory data are gone. Test it with "Don't keep activities" in developer options.

## Fragments and their lifecycle

A fragment has its own lifecycle inside its host activity, with an extra twist: the fragment and its **view** have different lifetimes. When a fragment goes onto the back stack, its view is destroyed (`onDestroyView`) but the fragment object stays. When the user comes back, `onCreateView` runs again.

The main callbacks in order: `onAttach`, `onCreate`, `onCreateView`, `onViewCreated`, `onStart`, `onResume`, then on the way down `onPause`, `onStop`, `onDestroyView`, `onDestroy`, `onDetach`.

The practical consequence: observe data with `viewLifecycleOwner`, not the fragment itself, so observers are removed when the view is destroyed. Otherwise, each return from the back stack adds another observer that updates a dead view.

## Intents

An **intent** is a message asking the system to do something: start an activity, start a service or deliver a broadcast.

- An **explicit intent** names the exact class. Used inside your own app.
- An **implicit intent** describes an action and data, and the system finds apps whose **intent filters** match.

```kotlin
// Explicit: open our own details screen with an argument
val intent = Intent(this, DetailsActivity::class.java).putExtra("id", 42L)
startActivity(intent)

// Implicit: let the user pick an app to share text
val share = Intent(Intent.ACTION_SEND).apply {
    type = "text/plain"
    putExtra(Intent.EXTRA_TEXT, "Check out Korkai")
}
startActivity(Intent.createChooser(share, "Share via"))
```

A **PendingIntent** wraps an intent so another app or the system (a notification, an alarm) can fire it later with your app's identity. On recent Android versions you must say whether it is mutable or immutable with `FLAG_IMMUTABLE` or `FLAG_MUTABLE`; prefer immutable.

**Launch modes** control how activities stack in a task: `standard` creates a new instance every time, `singleTop` reuses the instance already at the top (delivering `onNewIntent`), `singleTask` keeps one instance in its task and clears activities above it, and `singleInstance` puts the activity alone in its own task.

## Services and background work

A **Service** runs work without a UI. There are three flavours:

- **Started service**: started with `startService`, runs until it stops itself.
- **Bound service**: other components connect with `bindService` and call it through an interface; it lives while clients are bound.
- **Foreground service**: shows a persistent notification and tells the system the user is aware of it, for example music playback, navigation or an active call. Since Android 14 it must declare a foreground service type in the manifest.

A service runs on the **main thread** by default. It is not a background thread; you still need coroutines or threads inside it.

Since Android 8, apps in the background can no longer start ordinary background services freely, and Android keeps tightening limits to save battery. For work that must happen eventually, even if the app closes or the phone restarts (uploading logs, syncing data), use **WorkManager**. It lets you set constraints (only on Wi-Fi, only while charging), retries with backoff and survives reboots.

| Need | Use |
|---|---|
| Work tied to a screen (load a profile) | Coroutine in `viewModelScope` |
| User-visible ongoing task (music, navigation) | Foreground service |
| Deferrable, guaranteed work (sync, upload) | WorkManager |
| Exact time alarm (calendar reminder) | AlarmManager, used sparingly |

## Jetpack Compose basics

Compose is Android's modern, declarative UI toolkit. Instead of finding views and mutating them, you write functions that describe the UI for the current state, and Compose re-runs them (**recomposition**) when that state changes.

```kotlin
@Composable
fun Counter() {
    var count by rememberSaveable { mutableIntStateOf(0) }
    Button(onClick = { count++ }) {
        Text("Clicked $count times")
    }
}
```

- `mutableIntStateOf` (or `mutableStateOf`) creates observable state; reading it subscribes the composable to changes.
- `remember` keeps a value across recompositions. `rememberSaveable` also keeps it across configuration changes and process death.
- **State hoisting**: move state up to the caller and pass the value plus an event callback down, so the composable is stateless, reusable and easy to test:

```kotlin
@Composable
fun SearchBar(query: String, onQueryChange: (String) -> Unit) {
    TextField(value = query, onValueChange = onQueryChange, label = { Text("Search") })
}
```

- Side effects go in effect APIs, not directly in the function body: `LaunchedEffect(key)` runs a coroutine when the key changes.
- Lists use `LazyColumn`, which only composes visible items. Give items a stable `key` so state follows the item when the list changes.

Composable functions can run often and in any order, so keep them fast and free of side effects, exactly like React components.

## Interview questions

**Q:** Describe the activity lifecycle.

`onCreate` sets up the activity, `onStart` makes it visible, `onResume` puts it in the foreground for input. Going away, `onPause` runs when it loses focus, `onStop` when it is no longer visible and `onDestroy` when it is finished or recreated. `onRestart` runs before `onStart` when a stopped activity comes back.

**Q:** What happens to an activity on rotation, and how do you keep data?

By default the activity is destroyed and recreated, losing its fields. Keep screen data in a ViewModel, which survives configuration changes, and keep small essential values in saved instance state or `SavedStateHandle`, which also survives process death.

**Q:** In what order are callbacks called when activity A opens activity B?

A `onPause`, then B `onCreate`, `onStart`, `onResume`, then A `onStop` once B is fully visible. Heavy work in A's `onPause` delays B appearing.

**Q:** Explicit vs implicit intents?

An explicit intent names the target component directly and is used within your app. An implicit intent declares an action and data, and the system resolves it to any app with a matching intent filter, like sharing or opening a link.

**Q:** Service vs WorkManager?

A service runs code without UI, on the main thread by default, and background services are heavily restricted on modern Android. Use a foreground service for user-visible ongoing work. Use WorkManager for deferrable work that must be guaranteed to run, with constraints and retries, even after the app closes or the device reboots.

**Q:** Why use `viewLifecycleOwner` in fragments?

A fragment's view can be destroyed and recreated while the fragment object survives on the back stack. Observing with the fragment's own lifecycle would leave observers attached to a destroyed view and add duplicates on return. The view lifecycle owner removes them in `onDestroyView`.

**Q:** What are `remember` and state hoisting in Compose?

`remember` stores a value across recompositions of a composable. State hoisting moves state to the caller, passing the value and change callbacks down, so composables are stateless, reusable and testable, and there is a single source of truth.

**Q:** `lateinit` vs `lazy`?

`lateinit` is for a mutable non-null `var` that you assign later, such as an injected dependency; reading it before assignment throws. `lazy` is for a `val` computed once on first access and cached afterwards.

## Further reading

- [Android Developers: The activity lifecycle](https://developer.android.com/guide/components/activities/activity-lifecycle)
- [Android Developers: Fragment lifecycle](https://developer.android.com/guide/fragments/lifecycle)
- [Android Developers: Intents and intent filters](https://developer.android.com/guide/components/intents-filters)
- [Android Developers: Jetpack Compose tutorial](https://developer.android.com/develop/ui/compose/tutorial)
- [Kotlin docs: Null safety](https://kotlinlang.org/docs/null-safety.html)
