---
title: Number theory for interviews: gcd, primes, fast power and mod
summary: The maths that shows up in coding rounds is small and repeatable. Learn Euclid's gcd, the sieve of Eratosthenes, fast exponentiation by squaring, working modulo 1e9+7, and counting factors such as trailing zeroes.
level: intermediate
minutes: 15
problems: find-greatest-common-divisor-of-array, count-primes-sieve-of-eratosthenes, pow-x-n, factorial-trailing-zeroes, ugly-number, print-all-divisors-of-a-number, power-of-two
---
You do not need a maths degree for coding interviews, but a handful of number-theory tools come up again and again: in direct questions ("count primes below n"), inside bigger problems ("return the answer modulo 1e9+7"), and as the hidden trick that turns a slow loop into a fast one. This lesson covers the five that matter most. Each is short to write; the value is knowing *why* it works so you can adapt it.

## Divisors in O(√n)

Divisors come in pairs: if `d` divides `n`, so does `n / d`, and one of the pair is at most `√n`. So loop `d` from 1 while `d * d <= n` and record both. Write the condition as `d * d <= n` rather than `d <= sqrt(n)` to avoid floating-point surprises. The same bound gives a fast primality test: `n` is prime if no `d` from 2 to `√n` divides it.

## Greatest common divisor: Euclid's algorithm

The gcd of `a` and `b` does not change if you replace the larger number by its remainder: `gcd(a, b) = gcd(b, a % b)`, and `gcd(a, 0) = a`. The numbers shrink at least as fast as the Fibonacci sequence grows in reverse, so this takes O(log min(a, b)) steps.

From gcd you get the least common multiple for free: `lcm(a, b) = a / gcd(a, b) * b`. Divide first so the intermediate value does not overflow.

**Find Greatest Common Divisor of Array** asks for the gcd of the smallest and largest elements, which is a direct use.

```python
def gcd(a, b):
    while b:
        a, b = b, a % b
    return a

def find_gcd(nums):
    return gcd(min(nums), max(nums))

assert gcd(48, 18) == 6 and gcd(7, 0) == 7
assert find_gcd([2, 5, 6, 9, 10]) == 2
assert find_gcd([7, 5, 6, 8, 3]) == 1
```

```cpp
int gcdOf(int a, int b) {
    while (b) { int t = a % b; a = b; b = t; }
    return a;
}

int findGCD(const vector<int>& nums) {
    return gcdOf(*min_element(nums.begin(), nums.end()), *max_element(nums.begin(), nums.end()));
}
```

```java
class Solution {
    int gcd(int a, int b) {
        while (b != 0) { int t = a % b; a = b; b = t; }
        return a;
    }
    int findGCD(int[] nums) {
        int lo = Integer.MAX_VALUE, hi = Integer.MIN_VALUE;
        for (int x : nums) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
        return gcd(lo, hi);
    }
}
```

```javascript
function gcd(a, b) {
    while (b) [a, b] = [b, a % b];
    return a;
}

function findGCD(nums) {
    return gcd(Math.min(...nums), Math.max(...nums));
}

console.assert(gcd(48, 18) === 6 && gcd(7, 0) === 7);
console.assert(findGCD([2, 5, 6, 9, 10]) === 2);
```

C++ has `std::gcd` in `<numeric>`, Python has `math.gcd`, and Java has `BigInteger.gcd`, but interviewers often want to see the loop.

## The sieve of Eratosthenes

**Count Primes**: how many primes are less than `n`? Testing each number separately costs O(n√n). The sieve does better: assume every number from 2 up is prime, then for each prime `p`, cross out its multiples. Two details make it fast:

- Start crossing out at `p * p`, because smaller multiples `p * k` with `k < p` were already crossed out by `k`'s smallest prime factor.
- Stop the outer loop once `p * p >= n`.

The running time is O(n log log n), which is almost linear.

```python
def count_primes(n):
    if n < 3:
        return 0
    is_prime = [True] * n
    is_prime[0] = is_prime[1] = False
    p = 2
    while p * p < n:
        if is_prime[p]:
            for m in range(p * p, n, p):      # smaller multiples are already crossed out
                is_prime[m] = False
        p += 1
    return sum(is_prime)

assert count_primes(10) == 4                 # 2, 3, 5, 7
assert count_primes(0) == 0 and count_primes(2) == 0
assert count_primes(100) == 25
```

```cpp
int countPrimes(int n) {
    if (n < 3) return 0;
    vector<bool> isPrime(n, true);
    isPrime[0] = isPrime[1] = false;
    for (long long p = 2; p * p < n; ++p)
        if (isPrime[p])
            for (long long m = p * p; m < n; m += p) isPrime[m] = false;   // smaller multiples are done
    return count(isPrime.begin(), isPrime.end(), true);
}
```

```java
class Solution {
    int countPrimes(int n) {
        if (n < 3) return 0;
        boolean[] composite = new boolean[n];
        int count = 0;
        for (int p = 2; p < n; p++) {
            if (composite[p]) continue;
            count++;
            for (long m = (long) p * p; m < n; m += p) composite[(int) m] = true;   // smaller multiples are done
        }
        return count;
    }
}
```

```javascript
function countPrimes(n) {
    if (n < 3) return 0;
    const isPrime = new Uint8Array(n).fill(1);
    isPrime[0] = isPrime[1] = 0;
    for (let p = 2; p * p < n; p++)
        if (isPrime[p])
            for (let m = p * p; m < n; m += p) isPrime[m] = 0;   // smaller multiples are done
    return isPrime.reduce((a, b) => a + b, 0);
}

console.assert(countPrimes(10) === 4 && countPrimes(100) === 25 && countPrimes(2) === 0);
```

A variation stores the **smallest prime factor** of each number instead of a yes/no flag. Then any number up to `n` can be factorised in O(log n) by repeatedly dividing by its smallest prime factor, which is handy when a problem factorises many numbers.

## Fast power: exponentiation by squaring

**Pow(x, n)**: computing `x` to the power `n` by multiplying `n` times is O(n). Instead, use the binary digits of `n`:

- `x^n = (x^2)^(n/2)` when `n` is even.
- `x^n = x * x^(n-1)` when `n` is odd.

In loop form: while `n > 0`, if the lowest bit of `n` is 1, multiply the result by `x`; then square `x` and halve `n`. That is O(log n) multiplications. For a negative exponent, compute the power of `1/x` with `-n`. Watch the edge case `n = -2^31` in 32-bit languages: negating it overflows, so move `n` into a 64-bit variable first.

```python
def my_pow(x, n):
    if n < 0:
        x, n = 1 / x, -n
    result = 1.0
    while n:
        if n & 1:                    # this bit of the exponent is set
            result *= x
        x *= x
        n >>= 1
    return result

assert abs(my_pow(2.0, 10) - 1024.0) < 1e-9
assert abs(my_pow(2.1, 3) - 9.261) < 1e-9
assert abs(my_pow(2.0, -2) - 0.25) < 1e-9
```

```cpp
double myPow(double x, int n) {
    long long e = n;                         // avoid overflow when n is INT_MIN
    if (e < 0) { x = 1 / x; e = -e; }
    double result = 1.0;
    while (e) {
        if (e & 1) result *= x;              // this bit of the exponent is set
        x *= x;
        e >>= 1;
    }
    return result;
}
```

```java
class Solution {
    double myPow(double x, int n) {
        long e = n;                              // avoid overflow when n is Integer.MIN_VALUE
        if (e < 0) { x = 1 / x; e = -e; }
        double result = 1.0;
        while (e > 0) {
            if ((e & 1) == 1) result *= x;       // this bit of the exponent is set
            x *= x;
            e >>= 1;
        }
        return result;
    }
}
```

```javascript
function myPow(x, n) {
    if (n < 0) { x = 1 / x; n = -n; }
    let result = 1;
    while (n > 0) {
        if (n % 2 === 1) result *= x;            // this bit of the exponent is set
        x *= x;
        n = Math.floor(n / 2);                   // avoids 32-bit bitwise limits
    }
    return result;
}

console.assert(Math.abs(myPow(2, 10) - 1024) < 1e-9 && Math.abs(myPow(2, -2) - 0.25) < 1e-9);
```

## Working modulo 1e9+7

When a count gets huge (ways to climb stairs, paths in a grid, arrangements), problems ask for the answer modulo `M = 1_000_000_007`. The rules:

- `(a + b) % M` and `(a * b) % M` can be taken after every step, so numbers never grow beyond `M`.
- In C++ and Java, multiply in 64-bit (`long long` or `long`): two values below `M` multiply to about `10^18`, which fits in 64 bits but not 32.
- For subtraction, add `M` before taking the remainder: `(a - b + M) % M`, because `%` of a negative number is negative in C++, Java and JavaScript.
- Division does not work directly. Because `M` is prime, dividing by `b` is the same as multiplying by `b^(M-2) % M` (Fermat's little theorem), which you compute with the fast power above.
- JavaScript numbers lose precision above `2^53`, so multiply with `BigInt` or split the multiplication.

Fast power with a modulus, often written `modpow(base, exp, mod)`, is the same loop with `% mod` after each multiply. Python's built-in `pow(b, e, m)` already does it.

## Counting factors: trailing zeroes and ugly numbers

**Factorial Trailing Zeroes**: how many zeros end `n!`? Each zero needs a factor 10, which is 2 × 5. There are always more 2s than 5s, so count the 5s: `n // 5` numbers contribute one, `n // 25` contribute another, and so on. The answer is `n//5 + n//25 + n//125 + ...`, in O(log n).

**Ugly Number**: a number whose only prime factors are 2, 3 and 5. Divide out each of them as long as you can; the number is ugly if you end at 1. Numbers ≤ 0 are not ugly.

**Power of Two**: a positive `n` is a power of two exactly when it has one set bit, so `n > 0 and n & (n - 1) == 0`. This links number theory to the bit-manipulation lesson.

## Practice

1. Print All Divisors: pairs up to √n.
2. Power of Two: one set bit.
3. Ugly Number: divide out 2, 3 and 5.
4. Find GCD of Array: Euclid's algorithm.
5. Factorial Trailing Zeroes: count factors of 5.
6. Count Primes: the sieve from `p * p`.
7. Pow(x, n): squaring, with the negative and overflow cases.

## Keep learning

- [Euclidean algorithm on Wikipedia](https://en.wikipedia.org/wiki/Euclidean_algorithm): why remainders shrink fast.
- [Sieve of Eratosthenes on Wikipedia](https://en.wikipedia.org/wiki/Sieve_of_Eratosthenes): the sieve and its running time.
- [Exponentiation by squaring on Wikipedia](https://en.wikipedia.org/wiki/Exponentiation_by_squaring): the same idea for matrices and modular powers.
