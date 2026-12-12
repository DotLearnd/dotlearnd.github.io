---
title: Clocks, calendars and mensuration
summary: Three topics that appear in almost every placement and online assessment - clock angles and when the hands meet, the odd-days method for finding the day of any date, repeating calendars, and the area and volume formulas for 2D and 3D shapes - with worked examples and shortcuts.
level: beginner
minutes: 15
---
Service company tests (TCS NQT, Infosys, Wipro, Accenture, Cognizant) and many product company online assessments include a quantitative section where clocks, calendars and mensuration appear every year. Each topic rests on one or two ideas, so a little practice turns them into quick marks. This lesson gives you the core formula for each, the shortcut, and worked examples you can check.

## Clocks: the two speeds

- The minute hand moves 360° in 60 minutes: **6° per minute**.
- The hour hand moves 30° per hour: **0.5° per minute**.
- So the minute hand gains **5.5° per minute** on the hour hand.

**Angle between the hands at H hours M minutes:**

angle = |30H − 5.5M|

If the result is above 180°, subtract it from 360° to get the smaller angle.

**Example:** at 3:40, angle = |30 × 3 − 5.5 × 40| = |90 − 220| = **130°**.

**Example:** at 9:15, angle = |270 − 82.5| = **187.5°**, so the smaller angle is 360 − 187.5 = **172.5°**.

## When do the hands meet?

The minute hand must gain 360° to catch the hour hand again, which takes 360 / 5.5 = **720/11 = 65 5/11 minutes**. So the hands do not meet every 60 minutes.

- They coincide **11 times in 12 hours** and **22 times in a day**.
- They are **opposite** (180° apart) 11 times in 12 hours, 22 times a day.
- They are at **right angles** 22 times in 12 hours, **44 times a day**.

**Between H and H+1 o'clock, the hands coincide at** M = 60H / 11 minutes past H.

**Example:** between 4 and 5, M = 240 / 11 = **21 9/11 minutes past 4**.

For a general angle θ between H and H+1: solve 5.5M = 30H ± θ for M, keeping answers between 0 and 60.

**Example:** when between 2 and 3 are the hands at 90°? 5.5M = 60 + 90 gives M = 150 / 5.5 = **27 3/11 minutes past 2**. (5.5M = 60 − 90 is negative, so there is only one answer in that hour.)

## Faulty clocks

If a clock gains or loses time, find how much it is off per real hour and scale. **Example:** a clock gains 5 minutes every hour and is set right at 8 AM. When it shows 2 PM (6 hours on the clock), real time passed is 6 × 60 / 65 hours = 5 7/13 hours, so the real time is about **1:32 PM**.

## Calendars: odd days

**Odd days** are the days left over after complete weeks. The day of the week only depends on the total odd days.

- Ordinary year: 365 days = 52 weeks + **1** odd day.
- Leap year: 366 days = 52 weeks + **2** odd days.
- 100 years: 76 ordinary + 24 leap = 76 + 48 = 124 odd days → **5** odd days.
- 200 years: **3**, 300 years: **1**, 400 years: **0** odd days.

A year is a **leap year** if divisible by 4, except century years, which must be divisible by 400. So 2000 and 2400 are leap years; 1900 and 2100 are not.

Month odd days (non-leap): Jan 3, Feb 0 (1 in a leap year), Mar 3, Apr 2, May 3, Jun 2, Jul 3, Aug 3, Sep 2, Oct 3, Nov 2, Dec 3.

Number the days: **0 Sunday, 1 Monday, 2 Tuesday, 3 Wednesday, 4 Thursday, 5 Friday, 6 Saturday**.

## Worked example: 15 August 1947

1. Complete years before 1947: 1946 years = 1600 + 300 + 46.
   - 1600 years: 0 odd days. 300 years: 1.
   - 46 years: 11 leap years (1904 to 1944) and 35 ordinary: 22 + 35 = 57 → 57 mod 7 = **1**.
   - Total so far: 0 + 1 + 1 = 2.
2. 1947 up to 15 August: Jan 3, Feb 0, Mar 3, Apr 2, May 3, Jun 2, Jul 3, and 15 days of August → 1. Sum 17 → **3**.
3. Total: 2 + 3 = 5 → **Friday**.

## Repeating calendars

Two years share a calendar when they are the same type (both leap or both ordinary) and the odd days between their starts add up to a multiple of 7.

**Example:** which year after 2026 has the same calendar? Add odd days year by year from 2026: 2026 (1), 2027 (1), 2028 (2), 2029 (1), 2030 (1), 2031 (1), 2032 (2), 2033 (1), 2034 (1), 2035 (1), 2036 (2). Total 14, a multiple of 7, and 2037 is an ordinary year like 2026, so the answer is **2037**.

Shortcuts: for an ordinary year just after a leap year, add 6; for most other ordinary years, add 11 (check the leap pattern); a leap year usually repeats after **28 years**.

## Mensuration: 2D shapes

| Shape | Area | Perimeter |
|---|---|---|
| Rectangle l × b | l × b | 2(l + b) |
| Square side a | a² | 4a |
| Triangle | ½ × base × height | sum of sides |
| Triangle (Heron) | √(s(s−a)(s−b)(s−c)), s = (a+b+c)/2 | a + b + c |
| Equilateral side a | (√3/4) a² | 3a |
| Circle radius r | πr² | 2πr |
| Sector angle θ | (θ/360) πr² | arc = (θ/360) 2πr |
| Trapezium | ½ × (sum of parallel sides) × height | sum of sides |
| Rhombus | ½ × d₁ × d₂ | 4 × side |

**Example:** a triangle with sides 13, 14, 15: s = 21, area = √(21 × 8 × 7 × 6) = √7056 = **84**.

## Mensuration: 3D shapes

| Solid | Volume | Surface area |
|---|---|---|
| Cuboid l × b × h | lbh | 2(lb + bh + hl) |
| Cube side a | a³ | 6a² |
| Cylinder | πr²h | curved 2πrh, total 2πr(r + h) |
| Cone | ⅓ πr²h | curved πrl, where l = √(r² + h²) |
| Sphere | (4/3) πr³ | 4πr² |
| Hemisphere | (2/3) πr³ | total 3πr² |

**Example:** a cylinder with r = 7 cm, h = 10 cm, using π = 22/7: volume = 22/7 × 49 × 10 = **1540 cm³**.

**Example:** how many spheres of radius 1 cm can be made by melting a sphere of radius 3 cm? Volume ratio = 3³ / 1³ = **27**.

**Percentage change shortcut:** if each side of a square grows by 10%, area grows by 10 + 10 + (10 × 10)/100 = **21%**. For volume of a cube with each side up 10%: 1.1³ = 1.331, so **33.1%**.

## Exam tips

- Learn the month odd-day sequence (3, 0, 3, 2, 3, 2, 3, 3, 2, 3, 2, 3) by heart.
- Use π = 22/7 when radii are multiples of 7, since options are usually built that way.
- For clock questions, write 5.5M = 30H ± θ immediately and solve.
- Check units: convert cm to m (and cm³ to litres: 1000 cm³ = 1 litre) before choosing an option.

## Interview questions

**Q:** What is the angle between the hands at 3:40?

|30 × 3 − 5.5 × 40| = 130°.

**Q:** How many times do the hands of a clock coincide in a day?

22 times, because they meet every 65 5/11 minutes, 11 times every 12 hours.

**Q:** What day was 15 August 1947?

Friday, by adding odd days: 2 from the complete years and 3 from 1947 up to the date.

**Q:** Is 2100 a leap year?

No. Century years must be divisible by 400.

**Q:** If the radius of a circle increases by 20%, by how much does the area increase?

1.2² = 1.44, so by 44%.

## Further reading

- [Clock aptitude questions (IndiaBix)](https://www.indiabix.com/aptitude/clock/) practice problems with solutions
- [Calendar aptitude questions (IndiaBix)](https://www.indiabix.com/aptitude/calendar/) practice problems on odd days and dates
