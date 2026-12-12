---
title: Debugging a slow Linux server
summary: A method for the interview favourite "the server is slow, what do you do?" - the USE method, load average explained, the first-minute commands (uptime, dmesg, vmstat, mpstat, pidstat, iostat, free, sar, top), reading CPU, memory, disk and network saturation, and how to go deeper with strace and perf.
level: intermediate
minutes: 16
---
"Users say the service is slow and you have SSH access to the box. Walk me through what you do." This question appears in SRE, DevOps, backend and even new-grad interviews because it tests whether you understand how the OS uses its resources, not whether you remember one command. Weak answers list random tools. Strong answers follow a method, explain what each number means, and narrow down from the whole machine to one process to one cause.

## Start with a method: USE

Brendan Gregg's **USE method** says: for every resource, check

- **Utilisation:** how busy it is (for example 90% CPU busy).
- **Saturation:** how much work is queued waiting for it (run queue length, disk queue depth, swapping).
- **Errors:** error counts (disk errors, dropped packets, failed allocations).

Resources to walk through: **CPUs, memory, storage devices, network interfaces**, plus software limits like file descriptors and thread pools. Saturation is often the key signal: a CPU at 100% with nothing queued may be fine, while a disk at 60% utilisation with a long queue is a bottleneck.

Before touching the box, ask questions: what does "slow" mean (latency or errors), since when, did anything change (a deploy, traffic, a cron job), is it one server or all of them? A problem on every host points to a shared dependency; one host points to that machine.

## Load average, correctly

`uptime` prints three numbers: the 1, 5 and 15 minute **load averages**.

```text
 14:02:11 up 41 days,  load average: 12.40, 6.10, 2.05
```

On Linux, load counts tasks that are **running or waiting to run on a CPU, plus tasks in uninterruptible sleep** (usually waiting for disk I/O). So high load does not always mean CPU is busy; it can mean processes are stuck on I/O. Compare it with the number of CPUs (`nproc`): a load of 12 on a 16-core box is fine, on a 2-core box it is overloaded. Here, 12.4 rising from 2.05 says the problem started in the last few minutes.

## The first sixty seconds

Netflix's performance team published a well-known checklist. In order:

```bash
uptime                 # load trend: getting worse or better?
dmesg -T | tail        # kernel errors: OOM kills, disk errors, TCP drops
vmstat 1               # run queue (r), swapping (si/so), CPU split (us/sy/id/wa/st)
mpstat -P ALL 1        # per-CPU: one core pinned at 100% means a single-threaded bottleneck
pidstat 1              # which processes use CPU, sampled each second
iostat -xz 1           # per-disk utilisation, queue size, await (latency)
free -m                # memory and the available column
sar -n DEV 1           # network throughput per interface
sar -n TCP,ETCP 1      # TCP connections and retransmits
top                    # overview to confirm what you found
```

## Reading the numbers

**CPU (vmstat, mpstat, pidstat)**

- `r` in vmstat larger than the CPU count means tasks are waiting for CPU: **saturation**.
- `us` high: application code is busy. Find the process with pidstat, then profile it.
- `sy` high: lots of kernel work, often too many system calls or context switches.
- `wa` high: CPUs idle waiting on I/O, so look at disks.
- `st` (steal) high on a VM: the hypervisor is giving your CPU time to other tenants.
- One CPU at 100% while others idle: a single-threaded process or one hot lock.

**Memory (free, vmstat, dmesg)**

- Low **available** memory, plus `si`/`so` (swap in and out) above zero, means memory pressure and probably slow paging.
- `dmesg` lines like "Out of memory: Killed process" show the OOM killer at work.

**Disk (iostat -xz)**

- `%util` near 100% for a single disk means it is busy almost all the time (less meaningful on SSD arrays that serve requests in parallel).
- `aqu-sz` (queue size) above 1 and rising `r_await`/`w_await` mean saturation: requests are waiting.
- Then find who is doing I/O with `pidstat -d 1` or `iotop`.

**Network (sar -n DEV, sar -n TCP,ETCP, ss)**

- Throughput near the interface limit suggests saturation.
- Rising TCP **retransmits** point to packet loss or an overloaded peer.
- `ss -s` and `ss -tan state time-wait | wc -l` show connection counts; thousands of connections in one state can reveal leaks or port exhaustion.

**Software limits**

- "Too many open files" errors: check `ulimit -n` and `/proc/<pid>/limits`, and count descriptors in `/proc/<pid>/fd`.
- Thread pools or connection pools that are full make requests queue inside the app even when the OS looks idle. Application metrics and thread dumps show this.

## Going deeper on one process

Once you know which process and which resource:

- `strace -c -p <pid>` counts system calls for a few seconds. Lots of time in `futex` suggests lock contention; in `read`/`write` or `poll`, I/O waits. (strace slows the process a lot, so use it briefly in production.)
- `perf top` or `perf record -g -p <pid>` samples where CPU time goes, down to functions. **Flame graphs** turn those samples into a picture where the widest bars are the hottest code paths.
- `lsof -p <pid>` lists open files and sockets.
- For managed runtimes: thread dumps (`jstack`), GC logs, or `py-spy` for Python.

```seq
title: Narrowing down a slow server
actors: You, Machine, Process
You -> Machine: uptime, dmesg, vmstat
note: load 12 on 4 cores, wa 45 percent
You -> Machine: iostat -xz 1
note: sda queue 9, await 80 ms
You -> Process: pidstat -d 1 finds the backup job
You -> Process: reschedule backup, limit its I/O with ionice
```

## A worked example answer

"Load is 12 and rising on a 4-core VM. vmstat shows `r` around 3 but `wa` at 45%, so CPUs are mostly waiting on I/O, not busy. iostat shows the data disk with a queue of 9 and 80 ms write latency. pidstat -d shows a nightly backup job writing heavily since 14:00, which matches when latency rose. Short term I lower its I/O priority with `ionice` or pause it; long term I move backups to a replica or off-peak window and add an alert on disk latency." This structure (observe, explain the numbers, find the process, fix now, prevent later) is what interviewers want.

## Interview questions

**Q:** What is the USE method?

For every resource, check utilisation, saturation and errors, so you cover CPU, memory, disk and network systematically instead of guessing.

**Q:** Load average is 20. Is the server overloaded?

It depends on the CPU count and on why: Linux load includes tasks waiting on disk I/O. Compare with `nproc` and check vmstat's `r` and `wa`.

**Q:** vmstat shows high wa. What does it mean and what next?

CPUs are idle waiting on I/O. Check iostat for disk saturation and pidstat -d or iotop to find the process.

**Q:** How do you find which function is using the CPU?

Sample with `perf record -g` or `perf top` (or a runtime profiler) and read a flame graph.

**Q:** Memory looks fine but the app is slow and its thread pool is full. What could it be?

A slow downstream dependency or lock contention holding threads; check thread dumps, connection pool metrics and latency of calls to databases or other services.

## Further reading

- [The USE Method (Brendan Gregg)](https://www.brendangregg.com/usemethod.html) the method and a checklist per resource
- [Linux Performance Analysis in 60,000 Milliseconds (Netflix Tech Blog)](https://netflixtechblog.com/linux-performance-analysis-in-60-000-milliseconds-accc10403c55) the first-minute command checklist explained
