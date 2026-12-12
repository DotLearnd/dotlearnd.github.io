---
title: The frontend machine coding round - debounce, autocomplete, infinite scroll and more
summary: How the 60-90 minute machine coding round is judged, a plan for using the time, and worked solutions for the most asked problems - debounce and throttle, an autocomplete box, infinite scroll with IntersectionObserver, and a star rating widget.
level: intermediate
minutes: 18
---
Indian product companies (Flipkart, Swiggy, Razorpay, Atlassian India, Uber and many startups) love the **machine coding round** for frontend roles: you get 60 to 90 minutes to build a small working feature in plain JavaScript or React, then walk the interviewer through it. Unlike a DSA round there is no single right answer. You are judged on whether it works, how clean and modular the code is, how you handle edge cases, and how you talk about trade-offs. This lesson gives you a plan for the time and full solutions to the problems that come up again and again.

## How you are judged

- **It works.** A finished, simple version beats a half-built clever one. Get the core flow working first.
- **Structure.** Small functions or components with clear names, state kept in one obvious place, no copy-pasted blocks.
- **Edge cases.** Empty input, no results, slow network, errors, very long text, fast typing, keyboard users.
- **Performance basics.** Debouncing input, not re-rendering everything, cleaning up listeners and timers.
- **Accessibility basics.** Real buttons and labels, keyboard support, sensible ARIA where it helps.
- **Communication.** You explain choices and say what you would add with more time.

## A plan for 90 minutes

| Time | Do |
|---|---|
| 0-10 min | Ask questions: required features, design, data source, browsers, React or vanilla. Write a short list of features. |
| 10-15 min | Sketch components and state. |
| 15-60 min | Build the core flow end to end with simple styling. |
| 60-75 min | Edge cases: loading, error, empty, keyboard. |
| 75-90 min | Clean up names, remove dead code, and prepare to explain. |

Commit to a working version early, then improve it. If you are stuck on styling, leave it plain.

## Problem 1: debounce and throttle

Almost every machine coding round touches this, and it is often asked on its own.

- **Debounce:** run the function only after the calls stop for `wait` ms. Used for search boxes, so you call the API once the user pauses typing.
- **Throttle:** run the function at most once every `wait` ms. Used for scroll and resize handlers.

```javascript
function debounce(fn, wait) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), wait);
  };
}

function throttle(fn, wait) {
  let last = 0;
  let timer = null;
  return function (...args) {
    const now = Date.now();
    const remaining = wait - (now - last);
    if (remaining <= 0) {
      clearTimeout(timer);
      timer = null;
      last = now;
      fn.apply(this, args);
    } else if (!timer) {
      // trailing call so the last event is not lost
      timer = setTimeout(() => {
        last = Date.now();
        timer = null;
        fn.apply(this, args);
      }, remaining);
    }
  };
}
```

Follow-ups to expect: add a `cancel()` method, support a `leading` option (fire immediately on the first call), and explain why `this` and `args` are preserved with `apply`.

## Problem 2: autocomplete (typeahead)

Requirements usually include: show suggestions as the user types, debounce the requests, highlight with arrow keys, select with Enter or click, close on Escape or outside click, and show loading, empty and error states.

The tricky part is **race conditions**: the user types "app", then "appl". If the response for "app" arrives after the one for "appl", stale results overwrite fresh ones. Fix it by ignoring old responses, either with an `AbortController` or by checking the query is still current.

```javascript
const input = document.querySelector('#q');
const list = document.querySelector('#suggestions');
let controller = null;
let active = -1;
let items = [];
const cache = new Map();

async function search(q) {
  if (!q.trim()) return render([]);
  if (cache.has(q)) return render(cache.get(q));
  controller?.abort();                 // cancel the previous request
  controller = new AbortController();
  list.setAttribute('aria-busy', 'true');
  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: controller.signal });
    const data = await res.json();
    cache.set(q, data);
    render(data);
  } catch (e) {
    if (e.name !== 'AbortError') renderError();
  } finally {
    list.removeAttribute('aria-busy');
  }
}

function render(data) {
  items = data;
  active = -1;
  list.innerHTML = '';
  if (!data.length) { list.innerHTML = '<li class="empty">No results</li>'; return; }
  data.forEach((text, i) => {
    const li = document.createElement('li');
    li.textContent = text;            // textContent, never innerHTML, for user-visible data
    li.id = `opt-${i}`;
    li.setAttribute('role', 'option');
    li.addEventListener('mousedown', () => choose(i));
    list.appendChild(li);
  });
}

function renderError() { list.innerHTML = '<li class="empty">Something went wrong. Try again.</li>'; }
function choose(i) { input.value = items[i]; list.innerHTML = ''; }

input.addEventListener('input', debounce(e => search(e.target.value), 300));
input.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown') active = Math.min(active + 1, items.length - 1);
  else if (e.key === 'ArrowUp') active = Math.max(active - 1, 0);
  else if (e.key === 'Enter' && active >= 0) return choose(active);
  else if (e.key === 'Escape') return (list.innerHTML = '');
  else return;
  e.preventDefault();
  [...list.children].forEach((li, i) => li.classList.toggle('active', i === active));
  input.setAttribute('aria-activedescendant', `opt-${active}`);
});
```

Points to mention: the cache avoids repeat calls, `encodeURIComponent` protects the URL, `textContent` prevents XSS from results, `mousedown` fires before the input's `blur`, and the ARIA roles (`combobox`, `listbox`, `option`, `aria-activedescendant`) let screen readers follow the highlight.

## Problem 3: infinite scroll

Load the next page when the user nears the bottom. The modern way uses an **IntersectionObserver** on a sentinel element at the end of the list, which is cheaper than listening to every scroll event.

```javascript
const feed = document.querySelector('#feed');
const sentinel = document.querySelector('#sentinel');
let page = 1, loading = false, done = false;

async function loadMore() {
  if (loading || done) return;
  loading = true;
  sentinel.textContent = 'Loading…';
  const res = await fetch(`/api/posts?page=${page}`);
  const { posts, hasMore } = await res.json();
  const frag = document.createDocumentFragment();   // one DOM write per page
  posts.forEach(p => {
    const div = document.createElement('article');
    div.textContent = p.title;
    frag.appendChild(div);
  });
  feed.appendChild(frag);
  page += 1;
  done = !hasMore;
  sentinel.textContent = done ? 'You are all caught up' : '';
  loading = false;
}

new IntersectionObserver(entries => {
  if (entries[0].isIntersecting) loadMore();
}, { rootMargin: '400px' }).observe(sentinel);   // start loading 400px early
```

Follow-ups: error and retry, keeping scroll position when returning to the page, and **virtualisation** (rendering only the visible rows) when the list reaches thousands of items.

## Problem 4: star rating

A small problem that tests state, events and accessibility. Requirements: hover previews, click sets, keyboard works, and the value can be read.

Build it with radio inputs styled as stars: radios give you keyboard arrows, focus and form value for free, which is exactly the kind of decision interviewers like to hear. If you build it with spans, you must add `role="radiogroup"`, `role="radio"`, `aria-checked`, `tabindex` and arrow key handling yourself.

## Other problems that come up

Todo list with filters, tabs and accordion, modal with focus trap, image carousel, nested comments, file explorer tree, progress bar queue, Kanban board with drag and drop, OTP input, pagination, a countdown timer, Tic-tac-toe and Snake. For each, list the state first (what changes), then the events that change it, then the rendering.

## Interview questions

**Q:** What is the difference between debounce and throttle?

Debounce waits until calls stop for a given time and then runs once; throttle runs at most once per interval while calls continue. Debounce suits search input; throttle suits scroll and resize.

**Q:** How do you stop stale autocomplete results from overwriting new ones?

Cancel the previous request with an AbortController, or tag each request and ignore any response that is not for the current query.

**Q:** Why use IntersectionObserver for infinite scroll?

It tells you when the sentinel enters the viewport without running code on every scroll event, so it is cheaper and simpler, and `rootMargin` lets you start loading early.

**Q:** How would you render 50,000 rows?

Virtualise: render only the rows in and near the viewport, with spacer elements for the rest, and reuse row elements as the user scrolls.

## Further reading

- [Intersection Observer API (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API) the API behind infinite scroll and lazy loading
- [GreatFrontEnd](https://www.greatfrontend.com/) practice questions for frontend interviews (many free)
