---
title: TypeScript for frontend developers
summary: The TypeScript you need for real frontend work and interviews - structural typing, unions and narrowing, generics, utility types, typing React props and state, typing API responses safely, strict mode, and the common mistakes interviewers look for.
level: intermediate
minutes: 16
---
Most frontend job descriptions now list TypeScript, and many take-home assignments expect it. TypeScript is JavaScript with a type system that runs at compile time. It catches whole classes of bugs before the code reaches a browser: a misspelled property, a missing case, a value that might be `undefined`. This lesson covers the parts you will use every day and the questions interviewers ask about them.

## Types describe shapes, not names

TypeScript uses structural typing. Two types are compatible if their shapes match, whatever they are called. This differs from Java or C#, where a class must explicitly implement an interface.

```typescript
interface Point { x: number; y: number }

function length(p: Point): number {
  return Math.hypot(p.x, p.y);
}

const fromApi = { x: 3, y: 4, label: 'A' };
length(fromApi); // fine: it has x and y
```

`interface` and `type` can both describe object shapes. A common rule: use `interface` for object shapes that might be extended, and `type` for unions, tuples and combinations. In interviews, saying "they are mostly interchangeable for objects, but only `type` can express unions directly, and interfaces can be merged by redeclaring them" is a solid answer.

## Unions and narrowing

A union says a value can be one of several types. Narrowing is how TypeScript works out which one you have inside a branch.

```typescript
type Id = string | number;

function show(id: Id): string {
  if (typeof id === 'number') {
    return id.toFixed(0); // id is number here
  }
  return id.toUpperCase(); // id is string here
}
```

The most useful pattern in frontend code is the discriminated union: each variant has a literal "tag" field. It models loading states, form steps and API results cleanly.

```typescript
type Remote<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ok'; data: T };

function render(r: Remote<string[]>): string {
  switch (r.status) {
    case 'idle': return 'Press load';
    case 'loading': return 'Loading...';
    case 'error': return 'Failed: ' + r.message;
    case 'ok': return r.data.join(', ');
  }
}
```

This makes impossible states impossible: you cannot have `data` while `status` is `'loading'`. Add an exhaustiveness check so the compiler tells you when someone adds a new status and forgets to handle it:

```typescript
function assertNever(x: never): never {
  throw new Error('Unhandled case: ' + JSON.stringify(x));
}
```

Call `assertNever(r)` in a `default` branch. If a case is missing, `r` is not `never` and compilation fails.

## any, unknown and never

- `any` switches type checking off. It spreads: anything you read from an `any` is also `any`. Avoid it except during migrations.
- `unknown` means "some value, type not yet known". You must narrow it before use. It is the safe choice for data from outside, such as `JSON.parse` output or `catch` errors.
- `never` is the type with no values. It appears in exhaustiveness checks and functions that always throw.

## Generics

Generics let a function or type work with many types while keeping the relationship between them.

```typescript
function first<T>(items: T[]): T | undefined {
  return items[0];
}

const n = first([1, 2, 3]);     // number | undefined
const s = first(['a', 'b']);    // string | undefined
```

Constraints narrow what `T` can be:

```typescript
function byId<T extends { id: string }>(items: T[], id: string): T | undefined {
  return items.find(item => item.id === id);
}
```

## Utility types you will use weekly

- `Partial<T>`: every property optional, useful for update payloads.
- `Required<T>`: every property required.
- `Pick<T, 'a' | 'b'>` and `Omit<T, 'c'>`: choose or drop properties.
- `Record<K, V>`: an object with keys `K` and values `V`.
- `ReturnType<typeof fn>` and `Parameters<typeof fn>`: reuse a function's types.
- `Readonly<T>`: prevent reassignment of properties.

```typescript
interface User { id: string; name: string; email: string; role: 'admin' | 'member' }

type UserUpdate = Partial<Omit<User, 'id'>>;
type RoleCounts = Record<User['role'], number>;
```

## Typing React components

Type props with an interface or type, and let TypeScript infer what it can.

```typescript
interface ButtonProps {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
}

function Button({ label, onClick, variant = 'primary', disabled }: ButtonProps) {
  return (
    <button className={variant} onClick={onClick} disabled={disabled}>
      {label}
    </button>
  );
}
```

For state, give `useState` a type when the initial value does not tell the whole story:

```typescript
const [user, setUser] = useState<User | null>(null);
const [status, setStatus] = useState<Remote<User>>({ status: 'idle' });
```

Event handlers have specific types such as `React.ChangeEvent<HTMLInputElement>` and `React.FormEvent<HTMLFormElement>`. Children are typed as `React.ReactNode`.

## Types do not exist at runtime

This is the most important idea for API work. TypeScript types are erased when the code compiles. If your type says the API returns `{ name: string }` but the server sends `{ name: null }`, nothing stops it at runtime.

```typescript
// Risky: the 'as' cast is a promise you cannot check
const user = (await res.json()) as User;
```

Safer options:

1. Treat the response as `unknown` and write a type guard that checks the fields.
2. Use a schema library (for example Zod) that validates the data and gives you the type from the same definition.
3. Generate types from an OpenAPI schema, and still validate at the boundary for untrusted data.

```typescript
function isUser(x: unknown): x is User {
  return typeof x === 'object' && x !== null
    && typeof (x as User).id === 'string'
    && typeof (x as User).name === 'string';
}
```

## Strict mode and tsconfig

Turn on `"strict": true` in `tsconfig.json` for new projects. It enables `strictNullChecks`, which forces you to handle `null` and `undefined`, and `noImplicitAny`, which stops untyped parameters silently becoming `any`. Two more options worth knowing are `noUncheckedIndexedAccess` (array and record lookups may be `undefined`) and `exactOptionalPropertyTypes`.

Migrating a JavaScript codebase works well file by file: enable `allowJs`, rename files to `.ts` one at a time, and tighten settings as you go.

## Common mistakes

- Using `as` casts to silence errors instead of fixing the type.
- Using `any` for API data instead of `unknown` plus validation.
- Overusing the non-null assertion `!`, which hides real `undefined` bugs.
- Writing huge, clever generic types that nobody can read. Simple types are easier to maintain.
- Forgetting that `enum` creates runtime code; many teams prefer union string literals like `'small' | 'large'`.

## Interview questions

1. **What is the difference between `interface` and `type`?** Both describe object shapes. Only `type` expresses unions, tuples and mapped types directly; interfaces can be extended and merged by redeclaration.
2. **What is the difference between `any` and `unknown`?** `any` disables checking; `unknown` requires narrowing before use, so it is the safe type for external data.
3. **What is a discriminated union and why use it for loading state?** Variants share a literal tag field; switching on it narrows the type and makes impossible states unrepresentable.
4. **Does TypeScript validate API responses at runtime?** No. Types are erased; validate at the boundary with type guards or a schema library.
5. **How do you make a switch statement exhaustive?** Add a `default` branch that passes the value to a function taking `never`, so a missing case is a compile error.
6. **Write a generic function that returns the item with a given id.** Constrain `T extends { id: string }` and use `find`, returning `T | undefined`.

## Further reading

- [TypeScript handbook](https://www.typescriptlang.org/docs/handbook/intro.html) - the official guide; read the sections on narrowing and generics.
- [MDN: JavaScript guide](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide) - the language TypeScript builds on.
