---
title: OS numericals practice - scheduling, page replacement, TLB, paging and disk scheduling
summary: Fully worked numericals of the kind asked in placement tests, GATE and interviews - round robin and SRTF with Gantt charts, FIFO, LRU and optimal page replacement, Belady's anomaly, effective access time, address translation, disk scheduling, semaphores and fork counts.
level: intermediate
minutes: 20
---
Theory questions in OS rounds are predictable, but online assessments (TCS NQT, Infosys, Wipro, Amazon OAs for some roles) and GATE-style tests love small numericals, and they are easy marks if you have a method. This lesson works through every common type step by step, with the full Gantt chart or frame table, so you can check your own working. Do each one on paper first, then compare. The definitions come from the earlier lessons on scheduling, memory and file systems; here the focus is purely on solving.

Two formulas you use in every scheduling question:

- **Turnaround time (TAT) = completion time − arrival time**
- **Waiting time (WT) = turnaround time − burst time**

## 1. Round robin

Time quantum 2. When a process's quantum ends at the same moment a new process arrives, the usual convention (and the one used here) is that the new arrival joins the ready queue first.

| Process | Arrival | Burst |
|---|---|---|
| P1 | 0 | 5 |
| P2 | 1 | 3 |
| P3 | 2 | 1 |
| P4 | 3 | 2 |

Step by step:

- 0-2: P1 runs (3 left). P2 and P3 arrived; queue is P2, P3, P1.
- 2-4: P2 runs (1 left). P4 arrived at 3; queue is P3, P1, P4, P2.
- 4-5: P3 runs and finishes.
- 5-7: P1 runs (1 left); queue is P4, P2, P1.
- 7-9: P4 runs and finishes.
- 9-10: P2 finishes.
- 10-11: P1 finishes.

Gantt chart: `| P1 0-2 | P2 2-4 | P3 4-5 | P1 5-7 | P4 7-9 | P2 9-10 | P1 10-11 |`

| Process | Completion | TAT | WT |
|---|---|---|---|
| P1 | 11 | 11 | 6 |
| P2 | 10 | 9 | 6 |
| P3 | 5 | 3 | 2 |
| P4 | 9 | 6 | 4 |

Average TAT = 29 / 4 = **7.25**. Average WT = 18 / 4 = **4.5**.

## 2. SRTF (shortest remaining time first, preemptive SJF)

| Process | Arrival | Burst |
|---|---|---|
| P1 | 0 | 8 |
| P2 | 1 | 4 |
| P3 | 2 | 9 |
| P4 | 3 | 5 |

- 0-1: only P1 is here, it runs (7 left).
- At 1, P2 arrives with 4, less than P1's 7: preempt. P2 runs 1-5 (later arrivals P3 with 9 and P4 with 5 never beat P2's remaining time).
- At 5, remaining: P1 7, P3 9, P4 5. P4 runs 5-10.
- Then P1 runs 10-17, then P3 runs 17-26.

Gantt chart: `| P1 0-1 | P2 1-5 | P4 5-10 | P1 10-17 | P3 17-26 |`

| Process | Completion | TAT | WT |
|---|---|---|---|
| P1 | 17 | 17 | 9 |
| P2 | 5 | 4 | 0 |
| P3 | 26 | 24 | 15 |
| P4 | 10 | 7 | 2 |

Average TAT = 52 / 4 = **13**. Average WT = 26 / 4 = **6.5**.

## 3. Page replacement with 3 frames

Reference string: `7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1` (20 references).

**FIFO** replaces the page that came in earliest. Faults happen at 7, 0, 1, 2, 3, 0, 4, 2, 3, 0, 1, 2, 7, 0, 1: **15 page faults**.

**LRU** replaces the page not used for the longest time.

| Ref | 7 | 0 | 1 | 2 | 0 | 3 | 0 | 4 | 2 | 3 | 0 | 3 | 2 | 1 | 2 | 0 | 1 | 7 | 0 | 1 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Fault? | F | F | F | F | | F | | F | F | F | F | | | F | | F | | F | | |

Total: **12 page faults**. Check one step: at the reference to 4, frames hold 2, 0, 3; the least recently used is 2 (last used before 0 and 3), so 4 replaces 2.

**Optimal** replaces the page that will not be used for the longest time in the future: **9 page faults**. Optimal is the lower bound; it cannot be built in practice because it needs the future, but it is used to judge other algorithms.

## 4. Belady's anomaly

With FIFO, more frames can cause **more** faults. Reference string `1 2 3 4 1 2 5 1 2 3 4 5`:

- 3 frames: **9 faults**
- 4 frames: **10 faults**

LRU and optimal are **stack algorithms** and never show this anomaly.

## 5. Effective access time with a TLB

TLB lookup 20 ns, memory access 100 ns, TLB hit ratio 80%. Assume a single-level page table.

- Hit: TLB (20) + memory (100) = 120 ns
- Miss: TLB (20) + page table in memory (100) + memory (100) = 220 ns

EAT = 0.8 × 120 + 0.2 × 220 = 96 + 44 = **140 ns**.

Some textbooks ignore the TLB lookup time; read the question carefully and state your assumption.

## 6. Address translation

32-bit logical addresses, page size 4 KB.

- Offset bits = log2(4096) = **12**, so page number bits = 32 − 12 = **20**.
- The page table has 2^20 entries. With 4-byte entries it takes 4 MB per process, which is why real systems use multi-level page tables.

Translate logical address `0x00003A7C` if page 3 maps to frame 7:

- Page number = top 20 bits = `0x00003` = 3. Offset = low 12 bits = `0xA7C`.
- Physical address = frame × page size + offset = 7 × 4096 + 0xA7C = **0x7A7C**.

## 7. Disk scheduling

Cylinders 0-199, head at 53, request queue `98, 183, 37, 122, 14, 124, 65, 67`.

| Algorithm | Order | Head movement |
|---|---|---|
| FCFS | 98, 183, 37, 122, 14, 124, 65, 67 | **640** |
| SSTF | 65, 67, 37, 14, 98, 122, 124, 183 | **236** |
| SCAN (moving toward 0) | 37, 14, (0), 65, 67, 98, 122, 124, 183 | 53 + 183 = **236** |
| LOOK (moving toward 0) | 37, 14, 65, 67, 98, 122, 124, 183 | 39 + 169 = **208** |

SSTF working: 12 + 2 + 30 + 23 + 84 + 24 + 2 + 59 = 236. SSTF can starve far-away requests; SCAN and LOOK avoid that.

## 8. Semaphores and fork

**Counting semaphore:** initial value 10, then 6 P (wait) and 4 V (signal) operations. Final value = 10 − 6 + 4 = **8**.

**fork count:**

```c
fork();
fork();
fork();
printf("hi\n");
```

Each `fork()` doubles the number of processes: 2 × 2 × 2 = 8 processes, so "hi" prints **8** times, and **7** new child processes are created. In general, n sequential forks give 2^n processes and 2^n − 1 children.

## Tips for the exam hall

- Draw the Gantt chart every time, even when it feels slow; most mistakes come from skipping it.
- Write the queue state after every step in round robin.
- For page replacement, write the frames under each reference and mark faults.
- State any assumption (tie-breaking, whether TLB time counts) in one line.

## Interview questions

**Q:** Why can't optimal page replacement be implemented?

It needs to know future references. It is used as a benchmark to compare practical algorithms like LRU.

**Q:** What is Belady's anomaly?

With FIFO, increasing the number of frames can increase the number of page faults for some reference strings. Stack algorithms like LRU and optimal do not have it.

**Q:** How does a TLB improve effective access time?

It caches recent page-to-frame translations, so most accesses skip the page table lookup in memory; with a high hit ratio the average time approaches one memory access plus the TLB lookup.

**Q:** Why does SSTF risk starvation?

It always serves the nearest request, so requests far from a busy region can wait indefinitely while new nearby requests keep arriving.

## Further reading

- [OSTEP: Scheduling introduction](https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-sched.pdf) metrics, FIFO, SJF, STCF and round robin worked through
- [OSTEP: Beyond physical memory, policies](https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf) optimal, FIFO, LRU and Belady's anomaly
