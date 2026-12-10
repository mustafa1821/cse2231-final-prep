# Catch-up review: everything before Midterm 2

These notes cover class meetings 1–41 (through Midterm 2). Each unit is a short lesson followed by practice questions on the website. Sections of the main study guide go deeper.


## R1. Reading contracts and math models

*Meetings 1–3 · HW01–HW03 · Lab01 palindromes, Lab02 smooth. Study guide: §1. Reading contracts*

Every OSU component is described by a **mathematical model**, and every method by a **contract**. You never reason about how a Queue is stored; you reason about its model value.

**Models you need.** A Queue, Stack, or Sequence is a *string of T*, written `<1, 2, 3>`. A Set is a *finite set*, `{1, 2}` (no order, no duplicates). A Map is a *finite set of (key, value) pairs* with no two pairs sharing a key. A SortingMachine is a triple *(insertion_mode, ordering, contents)* where contents is a *multiset* (duplicates allowed, no order). A NaturalNumber is just a non-negative integer.

**String notation.**
- `|s|` is the length. `<>` is the empty string.
- `s * t` concatenates. `<1, 2> * <3>` = `<1, 2, 3>`.
- `rev(s)` reverses. `entries(s)` is the *set* of entries, so `entries(<4, 4, 7>)` = `{4, 7}`.
- `s[i, j)` is the substring from position i up to but **not** including j, starting at 0. `<5, 6, 7, 8>[1, 3)` = `<6, 7>`.
- `|s| = |entries(s)|` is the standard way to say "s has no duplicates".

**Parameter modes.**
- `@restores x` (the default): x ends with the value it started with.
- `@updates x`: the new value of x is given by @ensures, usually in terms of `#x`, the old value.
- `@replaces x`: the old value is not used at all; only the new value matters.
- `@clears x`: x ends as its initial value (`<>`, `{}`, 0). The method may use the old value.

**@requires** is the caller's job. If the caller breaks it, the method may do anything, so it's a *precondition violation*, not an exception you test for. **@ensures** is the method's promise, assuming the requires held.

**Quantifiers.**
- `for all x where (P) (Q)` means: every x that satisfies P also satisfies Q. If no x satisfies P, it is **vacuously true**.
- `there exists x where (P) (Q)` means: at least one x satisfies both.

Contracts with `there exists a, b` are how a method says "split the string here". The ensures can be **non-deterministic** if more than one split works, for example when entries repeat.

**Tracing tables.** For each line of code, write each variable's value after that line. `#q` and `q` show up in tables when you check a contract by hand.


## R2. JUnit and component families

*Meetings 3–6 · HW02–HW05 · Lab03 JUnit, abstract classes. Study guide: §2. Testing with JUnit*

**Testing with JUnit.** A test case is one input plus its expected output, checked with `assertEquals(expected, actual)`. Expected comes first. Good test sets cover the following:
- **Routine** cases.
- **Boundary** cases: empty, length 1, largest and smallest values, the first and last positions.
- **Challenging** cases: duplicates, all-equal values, anything the code might special-case.

Check **every** parameter after the call, not just the return value. A method that restores q has to be tested to show q came back unchanged.

Only test inputs that satisfy `@requires`. A test that breaks the precondition isn't testing anything.

**The test-fixture pattern.** For a kernel, one abstract test class (for example `QueueTest`) is written against the interface. It calls two abstract factory methods:
- `constructorTest()` builds the implementation under test, for example `new Queue2<>()`.
- `constructorRef()` builds a trusted reference, `new Queue1L<>()`.

Helpers like `createFromArgsTest(...)` and `createFromArgsRef(...)` build objects with given entries. Each concrete subclass (`Queue2Test`) only fills in the factories. So the same tests run against every implementation, and the expected values come from the reference implementation.

**Component families.** Each component has layers:
- `QueueKernel extends Standard`: the kernel methods (enqueue, dequeue, length), plus the Standard methods clear, newInstance, and transferFrom.
- `Queue extends QueueKernel`: adds the secondary methods (front, replaceFront, append, flip, sort, ...).
- `QueueSecondary implements Queue` is an **abstract class**. It implements the secondary methods plus equals, hashCode, and toString, using **only kernel methods**.
- `Queue1L`, `Queue2`, ... `extends QueueSecondary` and implement the kernel methods plus the Standard methods.

So a new kernel class gets every secondary method for free. A kernel class may override a secondary method if its representation makes it faster.

**Abstract classes.** They can have instance methods with bodies, and constructors, but you can't use `new` on one. A class can extend one class and implement many interfaces.

**Java lists (HW05).** `java.util.List` with `ArrayList` and `LinkedList` comes up again later with the JCF.


## R3. Kernel implementations

*Meetings 6–13 · HW06–HW09 · P02 NaturalNumber on String. Study guide: §4. Kernel implementations*

A **kernel class** picks a **representation** (its private fields, "rep") and implements the kernel and Standard methods on it. The client never sees the rep.

**Two-level thinking.** The client sees the abstract model (a Queue is `<1, 2, 3>`). The implementer sees the fields (a Sequence `<1, 2, 3>`, two Stacks, a String...). Write kernel code by thinking about the **model values of the fields**, not how *those* are implemented.

Examples from class:
- **Queue1L:** wraps `java.util.LinkedList`.
- **Queue on Sequence (HW06):** the rep is `Sequence<T> entries`; enqueue is `entries.add(entries.length(), x)`; dequeue is `entries.remove(0)`.
- **NaturalNumber2:** a `Stack<Integer>` of digits, **reversed**, so 165 is `<5, 6, 1>` with the ones digit on top. Then multiplyBy10 is a push and divideBy10 is a pop.
- **Sequence on two Stacks (HW07):** `left` and `right`. The sequence is `rev(left) * right`, so the tops face each other at the "cursor". `setLengthOfLeftStack(n)` moves entries between them so position n is at the top of right. Nothing actually reverses a Stack; the reversal is just how we interpret the fields.
- **Set on Queue (HW08), Map on Queue (HW09):** a Queue with no duplicates, or no duplicate keys. Searching means rotating the queue all the way around (or a helper that moves the target to the front).
- **NaturalNumber on String (P02):** decimal digits, no leading zeros, and `""` is zero.

**Convention** (representation invariant): what must be true of the fields between calls. The constructor and every kernel method must make it true at the end, and may assume it at the start.

**Correspondence** (abstraction function): how to read the fields as a model value. Example: `this = rev($this.left) * $this.right`.

**Commutative diagram.** Going down the abstract side (the contract) and going through the implementation then interpreting must land on the same abstract value. Many different rep values can correspond to one abstract value; the correspondence must give *a* correct value for every rep that satisfies the convention.

**Kernel code rules (graded):**
- Write `this.` on every field.
- Use only the rep fields' own methods.
- Never call the class's own secondary methods.
- Keep the convention true by the end of every method.


## R4. Hashing

*Meetings 14–16 · HW10–HW11 · P03 Map with Hashing. Study guide: §5. Hashing*

**Why hash?** Searching a Queue or Set on Queue takes time proportional to n. Hashing splits the entries into **buckets** so a search only looks in one small bucket.

**How it works.** The rep is an array of smaller collections plus a size:
- Set4 has `Set<T>[] hashTable` and `int size`.
- Map4 (P03) has `Map<K, V>[] hashTable` and `int size`.

To find x's bucket: `mod(x.hashCode(), hashTable.length)`. Every operation (add, remove, hasKey, value) computes the bucket, then calls that bucket's own method.

**Mod vs. %.** Java's `%` can be negative: `-4 % 7` is `-4`, which is not a legal index. The mathematical mod is always between 0 and b − 1:
```java
private static int mod(int a, int b) {
    int r = a % b;
    if (r < 0) {
        r = r + b;
    }
    return r;
}
```
(HW10.)

**A good hash function** spreads keys evenly over the buckets, and equal objects must get equal hash codes. If every key lands in one bucket, hashing is no faster than the plain Queue version. More buckets than entries, with a good spread, gives close to constant-time operations.

**Set4's convention** (from the slides), in plain words:
1. There is at least one bucket.
2. Every entry x sits in bucket `x.hashCode() mod |hashTable|`.
3. No bucket is null.
4. size equals the sum of the bucket sizes.

**Correspondence:** this = the union of all the buckets.

**HW11 style questions** give a hash function and a table size, and ask which bucket each key lands in, or how evenly a function spreads a set of keys. Work them out carefully with mod, not `%`.


## R5. BinaryTree and recursion

*Meetings 16–17 · HW12–HW13 · Lab09 height, isInTree. Study guide: §6. Binary trees and binary search trees*

**Model.** A binary tree is either empty, or a root label with a left subtree and a right subtree. Notation in contracts: `compose(x, L, R)` is a tree with root x.

**Words to know:**
- **size**: the number of nodes.
- **height**: the number of nodes on the longest root-to-leaf path. Empty is 0 and one node is 1.
- **leaf**: a node with two empty subtrees.
- **Complete tree**: every level is full except possibly the last, which fills from the left. Heaps use this.

**Kernel methods.** `assemble(root, left, right)` builds t from a root and two trees, which become empty. `disassemble(left, right)` takes t apart, returning the root and replacing left and right; t becomes empty. Plus `size()`.

`root()` and `height()` are secondary. When a question says "kernel methods only", stick to assemble, disassemble, size, and newInstance.

**The recursion pattern** (memorize this shape):
```java
public static <T> int something(BinaryTree<T> t) {
    int result = 0;                        // value for the empty tree
    if (t.size() > 0) {
        BinaryTree<T> left = t.newInstance();
        BinaryTree<T> right = t.newInstance();
        T root = t.disassemble(left, right);
        result = ... something(left) ... something(right) ...;
        t.assemble(root, left, right);     // restore t!
    }
    return result;
}
```

Forgetting the `assemble` is the classic mistake: it leaves t empty, which breaks @restores. Your HW13 `copy` lost points for this.

**Traversals:**
- Prefix: root, then left, then right.
- Infix (in order): left, root, right.
- Postfix: left, right, root.

**HW12 prefix string.** An empty tree is written `()`. A nonempty tree is the root, then `(`, the left subtree's string, the right subtree's string, then `)`. A single node a is written `a(()())`.


## R6. Binary search trees

*Meetings 18–19 · HW14 · Lab10 isInTree, removeSmallest · P04 Set on BST. Study guide: §6. Binary trees and binary search trees*

**BST property.** For every node, every label in the left subtree is smaller and every label in the right subtree is larger. In P04, Set3a uses a BST, so labels are unique.

**Search (isInTree).** Compare x with the root:
- equal: found
- smaller: search left only
- larger: search right only

That's why search time depends on the **height**, not the size. Your HW14 searched the wrong side and didn't reassemble.

**Insert (insertInTree).** Same walk. When you reach an empty tree, assemble x there as a leaf.

**removeSmallest.** Keep going left. The smallest label is the root of the first subtree whose left subtree is empty. Replace that node with its *right* subtree.

**Remove x (P04)** has three cases once you find the node:
1. It's a leaf: remove it.
2. It has one child: that child takes its place.
3. It has two children: replace its label with `removeSmallest(right)`, the in-order successor.

**Shape depends on insertion order.** Inserting sorted data (1, 2, 3, ...) makes a chain whose height equals its size, so everything is linear time. Random order gives height about log n.

**P04 rep:** `BinaryTree<T> tree`.
- Convention: tree is a BST, so no duplicates and the ordering property holds.
- Correspondence: this = labels(tree).


## R7. SortingMachine, insertion sort, quicksort

*Meetings 20–23 · HW15 insertion sort · HW16 quicksort. Study guide: §7. Sorting: SortingMachine, insertion sort, quicksort, heapsort*

**SortingMachine model:** `(insertion_mode: boolean, ordering: binary relation on T, contents: finite multiset of T)`. You use it in two phases:
1. **Insertion phase.** `add(x)` puts x in contents. It requires insertion mode.
2. **Extraction phase.** `changeToExtractionMode()` switches over (it requires insertion mode). Then `removeFirst()` removes and returns an entry that comes first under the ordering. It requires extraction mode and nonempty contents.

`size()`, `isInInsertionMode()`, and `order()` are always fine to call. In tracing tables, write values like `(true, ≤, {3, 1, 3})`.

**Comparator.** `order.compare(x, y)` returns a negative number, zero, or a positive number when x comes before, ties with, or comes after y. A "≥" comparator (like `IntegerGE`) puts the largest first.

**Insertion sort (HW15)** sorts a Queue:
- Repeatedly take entries off the front and `insertInOrder` each into a growing sorted Queue.
- insertInOrder moves entries that come before x to a temp queue, adds x, moves the rest, and transfers temp back.
- Time is about n² (each insert may scan everything).

**Quicksort (HW16)** on a Queue:
1. Dequeue the first entry as the **partitioner** (pivot).
2. **partition** the rest into `front` (entries ≤ pivot) and `back` (entries > pivot).
3. Recursively sort front and back.
4. The result is front, then the pivot, then back.

Average time is about n log n. The worst case (sorted input, so every partition is lopsided) is about n². The base case is a queue of length ≤ 1, which is already sorted.

**Machine implementations.**
- SortingMachine1L is a reference implementation.
- SortingMachine5a (P05) uses a heap, covered in the next unit.


## R8. Heaps and heapsort

*Meetings 24–26 · HW17 · Lab13 siftDown · P05 SortingMachine with heapsort. Study guide: §7. Sorting: SortingMachine, insertion sort, quicksort, heapsort*

**A heap** is a **complete** binary tree that is **heap ordered**: every node's label comes before (≤) its children's labels. So the root is the smallest. A heap is *not* a BST: there's no left/right ordering.

**Array embedding.** Store the tree level by level in an array.
- The root is at index 0.
- The children of i are at `2i + 1` and `2i + 2`.
- The parent of i is at `(i − 1) / 2`.

You also need the index of the **last** node: entries after it are junk, and the array can be bigger than the heap (from the slides).

**siftDown(top, last).** It requires both subtrees of top to already be heaps.
- If top has a child that comes before it, swap top with its **smaller** child, then continue from that child's position.
- Stop at a leaf, or when top is ≤ both children.
- Time is about log n.

**heapify.**
- Recursive version: heapify the left subtree, heapify the right subtree, then siftDown the root.
- Iterative version: siftDown every internal node from the last one (`(last − 1) / 2`) back to 0.
- Either way, about n time.

**removeFirst on a heap.**
1. The answer is the root.
2. Move the last entry to the root.
3. Shrink last.
4. siftDown the root.

**Heapsort:** heapify (about n), then n removeFirsts (each about log n), so about **n log n in every case**.

**P05 SortingMachine5a** keeps a Queue `entries` while in insertion mode. On `changeToExtractionMode` it builds the heap array from the queue. It also tracks `heapSize`, `insertionMode`, and `machineOrder`.

**HW17 heapOrdered** checks heap order recursively, using only nodes with index ≤ last.


## R9. Linked structures, standard methods, iterators

*Meetings 26–29 · HW18–HW19 · P06 List with retreat. Study guide: §8. Linked data structures*

**Nodes.** A private nested class `Node` with `T data` and `Node next` (List3 adds `previous`). A variable of type Node is a *reference*: draw it as an arrow. `p.next = q` changes an arrow. It never copies a node.

**Stack2 (HW18).** Fields: `Node top` and `int length`. There's no smart node, because a stack only works at one end.
```java
push(x):  Node p = new Node(); p.data = x; p.next = this.top; this.top = p; this.length++;
pop():    T result = this.top.data; this.top = this.top.next; this.length--; return result;
```

**Smart nodes.** These are extra nodes with no real data, kept so the code has no special cases.
- **Queue2** keeps `preFront` (a smart node) and `rear`. When empty, `rear` points at the smart node, so `rear.next = p` always works.
- **List2** (HW19, two smart nodes) has the fields `preStart`, `lastLeft`, `postFinish`, `leftLength`, `rightLength`.
  - The List model is a pair of strings (left, right), with the "cursor" between them.
  - `lastLeft` points at the last node of left (or at preStart if left is empty), so the first entry of right is at `lastLeft.next`.
- **List3 (P06)** is doubly linked with a smart node at each end, which makes `retreat` constant time.

**Standard methods** (every component has them):
- `clear()` resets to the initial value.
- `newInstance()` returns a new object of the same class, set to its initial value.
- `transferFrom(source)` makes this = #source and clears source. It requires that source is not this and is the same class.

When writing these, `createNewRep()` sets up a fresh rep. transferFrom copies the *references* from source's fields, then gives source a new rep.

**Aliasing.** Two references to one object. With `a = b` for objects, changing one changes the other. OSU contracts generally forbid passing the same object as two parameters.

**Iterators.** `for (T x : q)` calls `q.iterator()`, then `hasNext()` / `next()`. The rule: inside the loop, don't call any method on q (not even ones that restore it), and don't change x. OSU iterators don't support `remove()`. A linked iterator just keeps a `Node current` and walks `current = current.next`.


## R10. Tree, BugsWorld, Statement, and Program

*Meetings 30–37 · HW20–HW25 · P07 Program and Statement kernels. Study guide: §10. Tree, BL, Statement, and Program*

**General Tree.** A root and a **sequence** of any number of subtrees (children).
- `disassemble(children)` returns the root and fills a `Sequence<Tree<T>>`. Get the sequence from `t.newSequenceOfTree()`.
- `assemble(root, children)` builds the tree back.

Recursion loops over the children instead of looking at exactly left and right. The height is 1 + the largest child height; empty is 0.

**BugsWorld and BL.** Bugs on a grid run BL programs.
- **Primitive instructions:** `move`, `turnleft`, `turnright`, `infect`, `skip`.
- **Conditions:** `next-is-empty`, `next-is-wall`, `next-is-friend`, `next-is-enemy`, their `-not-` versions, `random`, and `true`.
- **Control:** `IF c THEN ... END IF`, `IF c THEN ... ELSE ... END IF`, `WHILE c DO ... END WHILE`. There are no variables.
- **New instructions:** `INSTRUCTION name IS ... END name`, which can be called by name.

**Abstract syntax tree (AST).** A Statement is a tree whose node labels have a **kind**: BLOCK, IF, IF_ELSE, WHILE, or CALL.
- A BLOCK has any number of statement children (the empty BLOCK is the initial value).
- IF and WHILE have a condition and exactly one BLOCK child.
- IF_ELSE has two BLOCK children.
- CALL is a leaf holding the instruction name.

**Statement kernel methods:**
- `kind()`
- `addToBlock(pos, s)`, `removeFromBlock(pos)`, `lengthOfBlock()`
- `assembleIf(c, s)` / `disassembleIf(s)`, plus the same for IfElse, While, and Call

Disassembling clears `this` to an empty BLOCK, and assembling clears the block arguments.

**Program.** The model is (name, context, body).
- context is a Map from instruction names to their BLOCK bodies; body is a BLOCK.
- Kernel methods: `name`/`setName`, `newContext`/`swapContext`, `newBody`/`swapBody`.
- Swapping is the only way in or out: swap an empty one in, use it, then swap it back.

**P07 representations:**
- Statement2 is a `Tree<StatementLabel>`. The label holds the kind, a condition, and an instruction name.
- Program2 has a `String name`, a `Map<String, Statement> context`, and a `Statement body`.
- Kernel methods use Tree's disassemble and assemble on the rep, and you have to check the kind with assertions.

**Pattern for recursion on Statement:** `switch (s.kind())`, with one case per kind. For BLOCK, remove child i, recurse, and add it back at i. For the others, disassemble, recurse, reassemble. Your HW22/HW23 (countOfPrimitiveCalls, renameInstruction, prettyPrint) all follow this pattern.


## R11. Grammars, tokenizing, and the start of recursive descent

*Meetings 38–41 · HW25–HW28 · Lab20 Tokenizer · Lab21 expression evaluation. Study guide: §11. Context-free grammars and tokenizing*

**Context-free grammar (CFG).** It has four parts:
- **terminals**: the actual characters or tokens
- **non-terminals**: names like `expr`
- a **start symbol**
- **rewrite rules** like `term → factor { mult-op factor }`

A string is in the language if you can **derive** it from the start symbol. Each step replaces one non-terminal using a rule.

**Derivation tree.** The root is the start symbol, internal nodes are non-terminals, and the leaves (read left to right) are the string. A grammar is **ambiguous** if some string has two different derivation *trees*. Two derivation orders for the same tree don't count.

**EBNF.** `{ x }` means zero or more x, which becomes a **while** loop in code. `[ x ]` means optional, which becomes an **if**. `a | b` is a choice, which becomes an if/else on the next character or token.

**The expression grammar.** Precedence comes from the layering:
```
expr      → term { add-op term }
term      → factor { mult-op factor }
factor    → ( expr ) | digit-seq
add-op    → + | -
mult-op   → * | /
```
Since * lives lower in the tree than +, it binds tighter. Writing the rules with `{ }` (instead of left recursion like `expr → expr add-op term`) keeps left-to-right grouping *and* makes the grammar codable.

**Tokenizer (HW26, Lab20).** Turn the BL source text into a Queue of **tokens**:
- keywords (`IF`, `THEN`, `END`, ...)
- identifiers (`move`, `turn-around`)
- conditions (`next-is-wall`)
- the end marker `### END OF INPUT ###`

Whitespace separates tokens and is dropped. Comments (`#` to the end of the line) are dropped. A token is a maximal run of non-whitespace characters. `Tokenizer.isKeyword`, `isIdentifier`, and `isCondition` classify a token.

**Recursive descent (HW28, Lab21).** Write one method per non-terminal. Each one consumes exactly its part of the input from the front and returns its value. The final exam's Part C goes deep on this.
