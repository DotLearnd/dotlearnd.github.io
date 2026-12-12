---
title: Virtual memory in practice
summary: What virtual memory means for real programs - a process's address space layout, fork and copy-on-write, mmap and the page cache, page faults (minor and major), swap and the OOM killer, huge pages, and how to read memory numbers like RSS and VSZ when a service looks like it is leaking.
level: intermediate
minutes: 16
---
The theory of paging and page replacement is in the memory management lesson. This lesson is about what that machinery does for real programs on Linux, because interviews for backend, SRE and systems roles ask practical questions: why `fork()` is cheap, why a process's virtual size is huge but its real memory is small, what a page fault costs, why the kernel killed your container, and why the free memory number looks scary on a healthy server.

## A process's address space

Each process sees its own flat range of virtual addresses. On 64-bit Linux the user half looks roughly like this, from low to high:

```text
  text      program code (read-only, executable, shared between processes)
  data/bss  global variables
  heap      grows up via brk/mmap (malloc)
  mmap area shared libraries, mapped files, large allocations, thread stacks
  stack     grows down, one per thread
  [kernel space above, not accessible from user mode]
```

`cat /proc/<pid>/maps` lists every region with its permissions. Only pages that are actually touched get physical memory, so a process can reserve gigabytes of address space while using a few megabytes.

## Reading memory numbers

| Number | Meaning |
|---|---|
| VSZ / VIRT | Total virtual address space reserved. Often huge and mostly harmless. |
| RSS / RES | Physical pages currently resident for this process, including shared libraries. |
| PSS | Proportional set size: shared pages divided among the processes sharing them. Better for "who uses memory". |
| Shared | Resident pages shared with others, like libc or a shared mapping. |

A Java or Go service with 20 GB VSZ and 400 MB RSS is normal: runtimes reserve address space up front. Watch **RSS growing over time** to detect leaks, and look at PSS when many processes share code.

On the whole machine, `free -h` shows little "free" memory on a healthy server because Linux uses spare RAM for the **page cache**. Look at the **available** column instead: it counts cache that can be dropped instantly.

## Page faults

A **page fault** is the CPU telling the kernel "this virtual page has no valid mapping right now". It is normal and constant.

- **Minor fault:** the data is already in RAM (for example in the page cache, or a zero page on first touch of new heap memory); the kernel just fills in the page table. Microseconds.
- **Major fault:** the data must be read from disk (a file page not cached, or a swapped-out page). Milliseconds on SSD, far more on spinning disks. Many major faults per second is a performance problem.
- **Invalid access:** the address is not mapped at all or the permission is wrong, so the process gets **SIGSEGV** (segmentation fault).

`ps -o min_flt,maj_flt -p <pid>` or `perf stat` shows the counts.

## fork and copy-on-write

`fork()` creates a child with a copy of the parent's address space. Copying every page would be slow, so Linux uses **copy-on-write (COW)**: parent and child share all pages, marked read-only. When either writes to a page, a fault happens, the kernel copies just that page, and the writer gets its private copy.

That makes `fork()` followed by `exec()` cheap, since the child replaces its memory before touching most pages. It also explains a classic production surprise: Redis takes snapshots by forking, and if the parent keeps writing heavily during the snapshot, many pages get copied and memory use can approach double.

## mmap and the page cache

`mmap` maps a file or anonymous memory into the address space.

```c
int fd = open("data.bin", O_RDONLY);
struct stat st; fstat(fd, &st);
char *p = mmap(NULL, st.st_size, PROT_READ, MAP_PRIVATE, fd, 0);
/* p[i] reads the file; pages load on first access through page faults */
```

- File pages come from the **page cache**, the same cache `read()` uses, so data read once is shared by every process mapping that file.
- `MAP_SHARED` writes go back to the file; `MAP_PRIVATE` writes are copy-on-write and stay private.
- Anonymous mappings (`MAP_ANONYMOUS`) back large `malloc` calls and thread stacks.

Benefits: no copy into a user buffer, lazy loading, easy random access. Costs: page faults are less predictable than explicit reads, and I/O errors arrive as `SIGBUS` instead of an error code. Databases debate this: LMDB embraces mmap, while many others prefer their own buffer pool for control.

## Overcommit, swap and the OOM killer

Linux by default **overcommits**: `malloc` succeeds even if there is not enough RAM, betting that not all memory will be touched. When real memory runs out:

1. The kernel reclaims page cache and other clean pages.
2. It swaps out anonymous pages if swap is configured. Heavy swapping makes everything slow (thrashing).
3. If it still cannot free memory, the **OOM killer** picks a process, mostly by memory use adjusted by `oom_score_adj`, and kills it with SIGKILL.

In containers, the limit is the cgroup memory limit. A Kubernetes Pod that exceeds its memory limit is killed with reason **OOMKilled** and exit code 137 (128 + 9 for SIGKILL), even if the node has free RAM. Set memory requests and limits from measured usage, and remember that page cache and tmpfs files can count toward the cgroup.

## Huge pages and the TLB

Normal pages are 4 KiB, so a 64 GB database heap needs 16 million page table entries, and the TLB (the CPU's cache of translations) misses often. **Huge pages** (2 MiB or 1 GiB) cover more memory per TLB entry and can speed up memory-heavy workloads. **Transparent huge pages** let the kernel do this automatically, but compaction pauses can cause latency spikes, which is why some databases recommend turning THP off and others use explicit huge pages.

## Interview questions

**Q:** Why is fork cheap on Linux?

Copy-on-write: the child shares the parent's pages read-only, and a page is copied only when one of them writes to it.

**Q:** Minor versus major page fault?

A minor fault maps a page that is already in RAM; a major fault must read it from disk or swap and is orders of magnitude slower.

**Q:** A process has 20 GB VSZ and 300 MB RSS. Is that a problem?

Usually not. VSZ counts reserved address space; RSS is what is actually resident. Watch RSS trends for leaks.

**Q:** Why does a healthy Linux server show almost no free memory?

Spare RAM is used for the page cache, which is dropped when programs need memory. The available figure is the one to watch.

**Q:** What does exit code 137 with OOMKilled mean in Kubernetes?

The container exceeded its cgroup memory limit and the kernel killed it with SIGKILL; raise the limit or reduce memory use.

## Further reading

- [OSTEP: Beyond Physical Memory: Mechanisms](https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys.pdf) swap, page faults and how the OS handles them
- [mmap(2) Linux manual page](https://man7.org/linux/man-pages/man2/mmap.2.html) every flag and its exact behaviour
