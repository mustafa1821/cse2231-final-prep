# CSE 2231 Final Exam Study Guide


## How to use this guide

The final covers the whole semester, but most points will come from the material after Midterm 2: Statement and Program, context-free grammars, recursive-descent parsing, code generation, interfaces, common methods, the Java Collections Framework, Java I/O, and Java loose ends. Professor Bucci builds most questions from the homeworks and projects, so every section below ties each idea back to the assignment where you practiced it. A separate practice exam goes with this guide.

### What the exam looks like (from Midterm 1)

Midterm 1 was 100 points, closed book, with one letter-sized sheet of notes and a handout of Javadoc API summaries. It had five parts:

| Part | Points | What it asked |
| --- | --- | --- |
| Multiple choice | 30 (10 × 3) | Concepts: parameter modes, design by contract, commutative diagrams, hashing, BSTs, for-each rules, Subversion |
| Contract reading | 16 | Decide if arguments meet a `@requires`, fill a tracing table from the `@ensures`, give the values of the quantified variables |
| Kernel implementation | 28 | Write kernel methods of Set on a Stack using a given private helper, always writing `this.` explicitly |
| Representation | 12 | Sequence on two stacks: pick valid representations, then write `flip` directly on the representation |
| Recursion | 14 | Write `isBalanced` on a BinaryTree with kernel methods only and a single `return` |

Expect the final to follow the same pattern with later topics: multiple choice, a contract or tracing question, one or two kernel or layered implementations, and recursive code. He confirmed there will be a recursive-descent parsing question like the projects.

### Rules his grading enforces

- Use only the methods the question allows (kernel only, layered only, no iteration, and so on).
- One `return` per method when he says so. Use a `result` variable.
- Restore every parameter the contract says is restored: disassemble, then reassemble.
- Write `this.` explicitly for every field and instance method.
- Check the empty case before calling a method whose precondition needs a non-empty value. You lost 3 points on Midterm 1 for this.

### Study plan for 8 to 10 hours

1. Hours 1 to 2: read sections 1 to 9 of this guide quickly. Redo the Midterm 1 questions you missed (section 19).
2. Hours 3 to 5: read sections 10 to 13 slowly. Write each recursive-descent method from memory: expression evaluator, boolean evaluator, `parseIf`, `parseWhile`, `parseBlock`.
3. Hours 5 to 7: read sections 14 to 18. Practice `equals`, `hashCode`, JCF loops, and try/catch code by hand.
4. Hours 7 to 10: take the practice exam on paper, timed, then check the answer key and reread the sections where you lost points.

Do everything by hand. The exam is on paper, with no compiler.

## 1. Reading contracts

A contract is a deal: if the caller makes the `@requires` true, the method guarantees the `@ensures` when it returns. If the precondition is false, the method may do anything, including crash or loop forever. The caller may assume the postcondition after the call. The method may assume the precondition. Nobody checks anything else.

### Mathematical models

| Program type | Math model |
| --- | --- |
| `int`, `NaturalNumber` | integer (NaturalNumber is non-negative) |
| `String` | string of character |
| `Queue<T>`, `Stack<T>`, `Sequence<T>`, `List<T>` | string of T (List: a pair of strings, left and right) |
| `Set<T>` | finite set of T |
| `Map<K, V>` | finite set of (K, V) with the function property: no key twice |
| `BinaryTree<T>`, `Tree<T>` | binary tree of T, tree of T |
| `SortingMachine<T>` | (insertion\_mode: boolean, ordering: binary relation on T, contents: finite multiset of T) |
| `Statement` | tree of STATEMENT\_LABEL |
| `Program` | (name: IDENTIFIER, context: CONTEXT, body: BLOCK) |

### Parameter modes

| Mode | Incoming value | Outgoing value |
| --- | --- | --- |
| restores (default, no tag) | used | same as incoming |
| `@updates` | used | may change, described by `#x` and `x` |
| `@replaces` | ignored | set by the method |
| `@clears` | used | the initial value (empty, 0, ...) |

`#x` means the value of `x` when the method was called. Plain `x` in `@ensures` means the value when it returns. The method name in `@ensures` stands for the return value, as in `length = |this|`.

### Notation you must read fluently

| Notation | Meaning |
| --- | --- |
| `<>`, `<x>`, `<1, 2, 3>` | empty string, one-entry string, string |
| `a * b` | concatenation |
| `\|s\|` | length of a string, size of a set |
| `rev(s)` | reverse of s |
| `entries(s)` | the set of entries in string s |
| `perms(s1, s2)` | s1 is a rearrangement of s2 |
| `s[i, j)` | substring from index i up to but not including j |
| `<x> is prefix of s` | s starts with x |
| `x is in entries(s)` | x appears in s |
| `{}`, `{1, 2}`, `union`, `intersection`, `\` | set notation |
| `DOMAIN(m)`, `RANGE(m)` | keys of a map, values of a map |
| `IS_TOTAL_PREORDER(r)`, `IS_SORTED(s, r)` | definitions used by sorting contracts |

### Quantifiers

- `for all x: T where (P) (Q)`: Q holds for every x that satisfies P. If no x satisfies P, the statement is **vacuously true**.
- `there exists x: T (P)`: some x makes P true.
- `there exists a, b: string of T (s = a * <x> * b and ...)` is the standard way to say where x sits in s. `|a|` is the position of x.

### How to answer contract questions

1. **Valid arguments:** plug the values into `@requires` and check every clause. On Midterm 1, `s = <4, 9, 8, 2, 8>` was invalid because `|s| = |entries(s)|` fails: 8 appears twice, so the length is 5 but there are only 4 distinct entries.
2. **Tracing tables:** restores-mode parameters keep their values. Cleared parameters become empty. Replaced and updated parameters, and the return value, come from `@ensures`.
3. **Quantified variables:** write out the actual strings for `a`, `b`, `c`, and so on. That is how you get partial credit.
4. **In English:** start with the smallest legal inputs, then slightly larger ones, then see the pattern.

### Worked example: smooth (HW 1 to 3)

```
@replaces s2
@requires |s1| >= 1
@ensures |s2| = |s1| - 1 and
  for all i, j: integer, a, b: string of integer
    where (s1 = a * <i> * <j> * b)
    (there exists c, d: string of integer
      (|c| = |a| and s2 = c * <(i+j)/2> * d))
```

s2 holds the averages of each neighboring pair in s1. With s1 = <2, 4, 6>, s2 becomes <3, 5> whatever it held before, and s1 stays <2, 4, 6>. With s1 = <7>, the where-clause can never be true, so the `for all` is vacuously true and s2 = <>. In the contract, `(i+j)/2` is exact math with truncation toward zero, so code like `(i + j) / 2` is wrong when the sum overflows an `int` (HW 4, integer average).

### Worked example: mystery (Midterm 1)

```
@clears s
@requires 0 < n and n < |s| and |s| = |entries(s)|
@ensures there exists a, b: string of integer
  (#s = a * b and mystery = b * rev(a) and |a| = n)
```

With s = <2, 4, 6, 0, 1> and n = 3: a = <2, 4, 6>, b = <0, 1>, so mystery = <0, 1, 6, 4, 2> and s = <> afterward. n stays 3, since it is an `int` passed by value.

## 2. Testing with JUnit

The JUnit test fixture pattern lets one set of tests check any kernel class. Every test calls `constructorTest()` and `constructorRef()` instead of naming a class, so changing the class under test means changing one method.

```java
public abstract class StackTest {
    protected abstract Stack<String> constructorTest();
    protected abstract Stack<String> constructorRef();

    private Stack<String> createFromArgsTest(String... args) {
        Stack<String> s = this.constructorTest();
        for (String x : args) {
            s.push(x);   // careful: push reverses the order
        }
        return s;
    }
    ...
}

public class Stack1LTest extends StackTest {
    @Override
    protected final Stack<String> constructorTest() {
        return new Stack1L<String>();
    }
    @Override
    protected final Stack<String> constructorRef() {
        return new Stack3<String>();   // a trusted implementation
    }
}
```

| Term | Meaning |
| --- | --- |
| `abstract` class / method | cannot be instantiated / must be overridden in a subclass |
| `protected` | callable and overridable in subclasses |
| `final` method | cannot be overridden further |
| `String... args` | varargs: zero or more arguments, used as an array |
| `@Test(expected = ...)` | the test passes only if that exception is thrown |

### Writing a good test case

Each test has three parts, and you check **every** value the call can change:

```java
@Test
public final void testRemoveFromBlockEnd() {
    // Setup: build the inputs and the expected results
    Statement sTest = this.createFromFileTest(FILE_NAME_1);
    Statement sRef = this.createFromFileRef(FILE_NAME_1);
    Statement nestedRef = sRef.removeFromBlock(4);
    // The call
    Statement nestedTest = sTest.removeFromBlock(4);
    // Evaluation: the receiver, the arguments, the return value
    assertEquals(sRef, sTest);
    assertEquals(nestedRef, nestedTest);
}
```

Choose test cases at the **boundaries** of each precondition: empty, one entry, many entries, first and last positions, duplicates where allowed, and values near `Integer.MAX_VALUE` and `Integer.MIN_VALUE`. Never test a call that breaks its precondition, because the behavior is undefined.

When there is no reference implementation, as with your WaitingLine, the expected value is built by `createFromArgs` with the same class, so you are trusting the kernel to build the expected value.

## 3. Component families and abstract classes

Every OSU component family has the same layers. Interfaces say **what**; classes say **how**.

```
Standard<Queue<T>>    Iterable<T>         interfaces
          \              /
           QueueKernel<T>                 math model, constructor, kernel methods
                 |  extends
              Queue<T>                    enhanced: all other methods
                 |  implements
           QueueSecondary<T>              abstract class: equals, hashCode, toString,
                 |  extends               and every secondary method, using kernel methods only
        Queue1L<T>   Queue2<T>            kernel classes: representation, constructor,
                                          Standard methods, kernel methods, iterator
```

| Piece | Contains | Example |
| --- | --- | --- |
| `Standard<T>` | `clear`, `newInstance`, `transferFrom` | all OSU types |
| Kernel interface | math model, constructor contract, kernel method contracts | `enqueue`, `dequeue`, `length` |
| Enhanced interface | contracts for secondary methods | `front`, `append`, `flip`, `sort` |
| Secondary class | **layered** bodies: written only with kernel methods | `QueueSecondary` |
| Kernel class | the representation, plus bodies that touch it directly | `Queue1L`, `Queue2` |

### Abstract classes

An abstract class implements an interface only partly. Java will not let you write `new` on it. Its job is to hold code written once that works for every kernel class: the secondary methods, plus `equals`, `hashCode`, and `toString`, which override `Object`'s versions that compare and print **references** instead of values.

Every class extends `Object` automatically. A kernel class extends the secondary class, which extends `Object`, so a kernel class only needs its constructors, the three Standard methods, the kernel methods, and the iterator.

### Layered vs. kernel implementations

- **Layered** (secondary) code calls only public methods. It never sees the representation. Example: `QueueSecondary.flip` dequeues, recurses, and enqueues.
- **Kernel** (non-layered) code works directly on the representation fields. On Midterm 1, `flip` for Sequence on two stacks had to be written on `left` and `right` with no Sequence methods.

Declared type vs. object type: in `Queue<Integer> q = new Queue1L<>();`, the declared (static) type is the interface `Queue`, and the object (dynamic) type is the class `Queue1L`. Always declare with the interface type.

## 4. Kernel implementations

A kernel class picks a **representation** (its private fields) and writes each kernel method directly on it. Two Javadoc tags tie the representation to the math model:

| Tag | Formal name | What it says | Who makes it true |
| --- | --- | --- | --- |
| `@convention` | representation invariant | which field values are allowed | constructor and every method, at the end |
| `@correspondence` | abstraction function | how to read the fields as a math value | nobody computes it; it is only a way of interpreting |

Rules: the constructor must make the convention true. Every method may **assume** the convention when it starts and must **restore** it before it returns. Inside a kernel class, never call a secondary (layered) method of the same family, and avoid calling the class's own public methods, because the convention may be temporarily false mid-method.

### Two-level thinking and the commutative diagram

Think about exactly two levels: the abstract value the client sees and the concrete representation you manipulate. The **commutative diagram** has abstract states on top and concrete states below. Going "up" is the correspondence. A method is correct when running the code on the concrete state and then going up gives the same abstract state as going up first and applying the contract. Every concrete state the code can reach must satisfy the convention.

### The representations you implemented

| Class | Representation | Convention | Correspondence |
| --- | --- | --- | --- |
| Queue on Sequence (HW 6) | `Sequence<T> entries` | none | `this = $this.entries` |
| NaturalNumber2 | `Stack<Integer> digits`, ones digit on top | digits 0 to 9, no 0 at the bottom (no leading zeros) | number read from bottom to top |
| NaturalNumber on String (Project 2) | `String rep` | only digits, no leading `'0'`, and 0 is `""` | `this` = rep read as decimal, 0 if empty |
| Sequence on two Stacks (HW 7) | `Stack<T> left, right` | none | `this = rev($this.left) * $this.right` |
| Set on Queue (HW 8) | `Queue<T> elements` | no duplicates | `this = entries($this.elements)` |
| Map on Queue (HW 9) | `Queue<Pair<K, V>> pairsQueue` | no two pairs with the same key | `this = entries($this.pairsQueue)` |
| Set/Map with hashing (Project 3) | array of Sets or Maps + `size` | each entry in bucket `mod(hashCode, length)`, size correct | union of the buckets |
| Set on BST (Project 4) | `BinaryTree<T> tree` | IS\_BST, no duplicates | `this = labels($this.tree)` |
| SortingMachine5a (Project 5) | queue, array heap, heapSize, insertionMode, comparator | heap ordered in extraction mode | contents = queue entries or heap\[0, heapSize) |
| Stack2, Queue2, List2/3 | linked nodes | see section 8 | see section 8 |

### Sequence on two stacks

The tops of the two stacks face each other at the "cursor." For `<4, 5, 6, 7>`, both `(<5, 4>, <6, 7>)` and `(<>, <4, 5, 6, 7>)` are valid representations. No code ever reverses a stack: the reverse is only in how you **read** `left`.

```java
private static <T> void setLengthOfLeftStack(Stack<T> leftStack,
        Stack<T> rightStack, int newLeftLength) {
    while (leftStack.length() < newLeftLength) {
        leftStack.push(rightStack.pop());
    }
    while (leftStack.length() > newLeftLength) {
        rightStack.push(leftStack.pop());
    }
}

public final void add(int pos, T x) {
    setLengthOfLeftStack(this.left, this.right, pos);
    this.right.push(x);
}

public final T remove(int pos) {
    setLengthOfLeftStack(this.left, this.right, pos);
    return this.right.pop();
}

public final int length() {
    return this.left.length() + this.right.length();
}

// Kernel flip (Midterm 1): just swap the two stacks.
public void flip() {
    Stack<T> temp = this.left;
    this.left = this.right;
    this.right = temp;
}
```

Why swapping works: rev(this) = rev(rev(left) \* right) = rev(right) \* left. After the swap, rev(newLeft) \* newRight is exactly rev(right) \* left. No loop and no recursion needed.

### Set on Queue / Set on Stack with a moveToFront helper

```java
// moveToFront(q, x): perms(q, #q) and if x is in entries(q) then <x> is prefix of q
public final void add(T x) { this.elements.enqueue(x); }

public final T remove(T x) {
    moveToFront(this.elements, x);
    return this.elements.dequeue();
}

public final T removeAny() { return this.elements.dequeue(); }

public final boolean contains(T x) {
    boolean result = false;
    moveToFront(this.elements, x);
    if (this.elements.length() > 0) {         // the check you missed on Midterm 1
        result = this.elements.front().equals(x);
    }
    return result;
}

public final int size() { return this.elements.length(); }
```

On a Stack, the same code uses `moveToTop`, then `pop` to look at the top and `push` it back. The empty check is still required, because `pop` and `top` need a non-empty stack. `add` needs no duplicate check: its `@requires` says x is not already in the set.

### NaturalNumber on String (Project 2)

```java
public final void multiplyBy10(int k) {
    if (!(this.rep.isEmpty() && k == 0)) {   // keep 0 as "", never "0"
        this.rep = this.rep + k;
    }
}

public final int divideBy10() {
    int result = 0;
    if (!this.rep.isEmpty()) {
        result = Character.digit(this.rep.charAt(this.rep.length() - 1), 10);
        this.rep = this.rep.substring(0, this.rep.length() - 1);
    }
    return result;
}

public final boolean isZero() { return this.rep.isEmpty(); }
```

## 5. Hashing

Hashing speeds up search by a **constant factor**: instead of searching all n entries, you search one of m buckets, about n/m entries. It does not change the order of growth in the worst case, since everything can land in one bucket.

1. Compute an integer from the key: `x.hashCode()`.
2. Reduce it to a bucket index in 0 to m−1: `mod(hashCode, m)`.
3. Store or look up the entry only in that bucket.

### Why `mod`, not `%`

Java's `%` keeps the sign of the left operand: `-7 % 3 == -1`. A hash code can be negative, so `%` can give a negative array index. The math `mod` always gives 0 to m−1:

```java
private static int mod(int a, int b) {
    assert b > 0 : "Violation of: b > 0";
    int result = a % b;
    if (result < 0) {
        result = result + b;
    }
    return result;
}
```

Worked: h(x) = 3x − 10, m = 13, x = 11 gives h = 23, and 23 mod 13 = **10** (Midterm 1, 1.5). For x = 2, h = −4, and −4 mod 13 = 9, while `-4 % 13` would be −4.

### Facts the multiple choice tests

- A hash function must be **fast**, or it defeats the purpose.
- It must be **deterministic**: equal values give equal hash codes. It does **not** have to return a non-negative number. That is why we take mod (Midterm 1, 1.6).
- Performance depends on how evenly the data spreads across buckets.
- A bucket can hold many entries. When n > m, the pigeonhole principle guarantees some bucket has more than one entry.
- Best case: each bucket has about n/m entries, so search takes about (1/m) of linear time.

### Map with hashing (Project 3)

Representation: `Map<K, V>[] hashTable` and `int size`. Convention: every pair is in bucket `mod(key.hashCode(), hashTable.length)`, and `size` equals the total number of pairs. Each kernel method computes the bucket and calls the bucket Map's method:

```java
public final void add(K key, V value) {
    int bucket = mod(key.hashCode(), this.hashTable.length);
    this.hashTable[bucket].add(key, value);
    this.size++;
}

public final Pair<K, V> remove(K key) {
    int bucket = mod(key.hashCode(), this.hashTable.length);
    this.size--;
    return this.hashTable[bucket].remove(key);
}

public final boolean hasKey(K key) {
    int bucket = mod(key.hashCode(), this.hashTable.length);
    return this.hashTable[bucket].hasKey(key);
}

public final int size() { return this.size; }
```

`removeAny` must find a **non-empty** bucket first. `size` is a field, not a loop, so it runs in constant time.

Good tests for hashing: negative hash codes, more keys than buckets, and removing until a bucket is empty.

## 6. Binary trees and binary search trees

### Math notation

A binary tree is either empty, `empty_tree`, or `compose(x, L, R)`: a root label x with left subtree L and right subtree R. `size(t)` is the number of nodes. `height(t)` is the number of nodes on the longest path from the root down, so the empty tree has height 0 and one node has height 1. `labels(t)` is the multiset of labels.

| Traversal | Order | BinaryTree use |
| --- | --- | --- |
| prefix (pre-order) | root, left, right | `treeToString` in HW 13: `a(b(()())c(()()))` |
| infix (in-order) | left, root, right | the BinaryTree **iterator**; gives a BST in sorted order |
| postfix (post-order) | left, right, root | evaluating expression trees |

### BinaryTree kernel methods

| Method | Effect |
| --- | --- |
| `assemble(root, left, right)` | `this = compose(root, #left, #right)`; **clears** left and right |
| `T disassemble(left, right)` | requires `this` non-empty; **replaces** left and right with the subtrees, **clears** `this`, returns the root |
| `size()` | number of nodes |
| secondary: `root()`, `height()`, `replaceRoot(x)`, iterator |  |

### The recursion pattern

Every recursive BinaryTree method has the same shape: handle the empty tree, take the tree apart, recurse on the subtrees, put it back together, and return one result.

```java
public static <T> int height(BinaryTree<T> t) {
    int result = 0;
    if (t.size() > 0) {
        BinaryTree<T> left = t.newInstance();
        BinaryTree<T> right = t.newInstance();
        T root = t.disassemble(left, right);
        result = 1 + Math.max(height(left), height(right));
        t.assemble(root, left, right);     // restore t
    }
    return result;
}
```

The same shape gives `size` (1 + size(left) + size(right)), `treeToString`, `copy`, `isBalanced` (Midterm 1, below), and `isHeapOrdered`. Two mistakes to avoid, both from your homework: forgetting `t.assemble` (t is not restored), and calling a static method as if it were an instance method (`left.copy()` instead of `copy(left)`).

```java
// Midterm 1, Q5: kernel methods only, a single return
private static <T> boolean isBalanced(BinaryTree<T> t) {
    boolean result = true;
    if (t.size() > 2) {
        BinaryTree<T> left = t.newInstance();
        BinaryTree<T> right = t.newInstance();
        T root = t.disassemble(left, right);
        result = Math.abs(left.size() - right.size()) <= 1
                && isBalanced(left) && isBalanced(right);
        t.assemble(root, left, right);
    }
    return result;
}

// HW 13: copy must also restore t
public static BinaryTree<Integer> copy(BinaryTree<Integer> t) {
    BinaryTree<Integer> result = t.newInstance();
    if (t.size() > 0) {
        BinaryTree<Integer> left = t.newInstance();
        BinaryTree<Integer> right = t.newInstance();
        Integer root = t.disassemble(left, right);
        BinaryTree<Integer> leftCopy = copy(left);
        BinaryTree<Integer> rightCopy = copy(right);
        result.assemble(root, leftCopy, rightCopy);
        t.assemble(root, left, right);
    }
    return result;
}
```

In `copy`, sharing `root` between the two trees is safe because `Integer` is immutable.

### Binary search trees

IS\_BST: for every node, every label in the left subtree is **smaller** than the root, and every label in the right subtree is **larger**. With no duplicates, an in-order traversal lists the labels in sorted order.

```java
// HW 14 / Lab 10: search only one side
public static <T extends Comparable<T>> boolean isInTree(BinaryTree<T> t, T x) {
    boolean result = false;
    if (t.size() > 0) {
        BinaryTree<T> left = t.newInstance();
        BinaryTree<T> right = t.newInstance();
        T root = t.disassemble(left, right);
        int cmp = x.compareTo(root);
        if (cmp == 0) {
            result = true;
        } else if (cmp < 0) {
            result = isInTree(left, x);      // smaller: go LEFT
        } else {
            result = isInTree(right, x);
        }
        t.assemble(root, left, right);
    }
    return result;
}

// Project 4: remove the smallest label (always the leftmost node)
private static <T> T removeSmallest(BinaryTree<T> t) {
    BinaryTree<T> left = t.newInstance();
    BinaryTree<T> right = t.newInstance();
    T root = t.disassemble(left, right);
    T result;
    if (left.size() == 0) {
        result = root;
        t.transferFrom(right);            // the root goes away, right takes its place
    } else {
        result = removeSmallest(left);
        t.assemble(root, left, right);
    }
    return result;
}
```

Your HW 14 had the direction backwards: when the root is **bigger** than x, x can only be in the **left** subtree.

**Insert:** go left or right by comparison until you reach an empty tree, then assemble a one-node tree there. Insertion order decides the shape: inserting sorted data makes a chain of height n.

**Remove x:**

1. Leaf: just remove it.
2. One subtree: replace the node with that subtree.
3. Two subtrees: replace the root's label with the **smallest label in the right subtree** (`removeSmallest(right)`). That keeps the BST property.

BST facts for multiple choice: the smallest label is the leftmost node and the largest is the rightmost. If the root's right subtree is empty, the root holds the **largest** value. With the ≥ ordering everything flips: bigger labels go left, so an empty right subtree means the root holds the **smallest** value (the answer to Midterm 1, 1.8). Search, insert, and remove take time proportional to the height: about log n when balanced, n in the worst case.

## 7. Sorting: SortingMachine, insertion sort, quicksort, heapsort

### SortingMachine

Model: `(insertion_mode: boolean, ordering: binary relation on T, contents: finite multiset of T)`. You write it with round brackets and a multiset in braces, for example `(false, ≥, {0, -1, 2})`. The order inside `{}` does not matter.

| Method | Requires | Effect |
| --- | --- | --- |
| constructor `(order)` | order is a total preorder | `(true, order, {})` |
| `add(x)` | insertion mode | adds x to contents |
| `changeToExtractionMode()` | insertion mode | insertion\_mode becomes false |
| `removeFirst()` | extraction mode, not empty | removes and returns a smallest entry by the ordering |
| `isInInsertionMode()`, `order()`, `size()` | none | report the model's parts |

A comparator: `compare(a, b) < 0` means a comes first. To reverse the natural order, swap the arguments: `return o2.compareTo(o1);` A **total preorder** must be total (for every x, y, r(x, y) or r(y, x)) and transitive.

### Insertion sort on a Queue (HW 15)

```java
private static <T> void insertInOrder(Queue<T> q, T x, Comparator<T> order) {
    Queue<T> temp = q.newInstance();
    while (q.length() > 0 && order.compare(q.front(), x) <= 0) {
        temp.enqueue(q.dequeue());
    }
    temp.enqueue(x);
    temp.append(q);          // moves the rest of q onto temp, clears q
    q.transferFrom(temp);
}

public void sort(Comparator<T> order) {
    Queue<T> temp = this.newInstance();
    while (this.length() > 0) {
        insertInOrder(temp, this.dequeue(), order);
    }
    this.transferFrom(temp);
}
```

### Quicksort on a Queue (HW 16)

```java
private static <T> void partition(Queue<T> q, T partitioner,
        Queue<T> front, Queue<T> back, Comparator<T> order) {
    front.clear();              // replaces mode
    back.clear();
    while (q.length() > 0) {    // clears mode
        T x = q.dequeue();
        if (order.compare(x, partitioner) <= 0) {
            front.enqueue(x);
        } else {
            back.enqueue(x);
        }
    }
}

public void sort(Comparator<T> order) {
    if (this.length() > 1) {
        T partitioner = this.dequeue();
        Queue<T> front = this.newInstance();
        Queue<T> back = this.newInstance();
        partition(this, partitioner, front, back, order);
        front.sort(order);
        back.sort(order);
        this.append(front);
        this.enqueue(partitioner);
        this.append(back);
    }
}
```

### Heaps

A **heap** is a **complete** binary tree (every level full except the last, which fills left to right) that is **heap ordered**: every node's label is ≤ its children's labels, so the smallest label is at the root. Heap ordered alone is not a heap: the shape must also be complete.

**Array embedding:** level by level, left to right. For the node at index i:

|  | Index |
| --- | --- |
| left child | 2i + 1 |
| right child | 2i + 2 |
| parent | (i − 1) / 2 |

The array `{1, 3, 2, 7, 4}` is the tree with root 1, children 3 and 2, and 7 and 4 under 3.

### siftDown and heapify (Project 5, Lab 13)

**siftDown** fixes a tree whose two subtrees are already heaps but whose root may be too big: swap the root with its **smaller** child and repeat from there.

```java
private static <T> void siftDown(T[] array, int top, int last,
        Comparator<T> order) {
    int left = 2 * top + 1;
    if (left <= last) {
        int smaller = left;
        int right = left + 1;
        if (right <= last && order.compare(array[right], array[left]) < 0) {
            smaller = right;
        }
        if (order.compare(array[top], array[smaller]) > 0) {
            exchangeEntries(array, top, smaller);
            siftDown(array, smaller, last, order);
        }
    }
}

// Make array[top..last] a heap: heapify both subtrees, then siftDown the root.
private static <T> void heapify(T[] array, int top, int last,
        Comparator<T> order) {
    int left = 2 * top + 1;
    if (left <= last) {
        heapify(array, left, last, order);
        heapify(array, left + 1, last, order);
        siftDown(array, top, last, order);
    }
}
```

**removeFirst on a heap:** take the root, move the last entry into the root, shrink the heap by one, and siftDown the root.

**Heapsort:** build a heap (heapify), then remove the root n times. In SortingMachine5a, `add` puts entries in a Queue during insertion mode. `changeToExtractionMode` copies them into an array, heapifies it, and sets `heapSize`. `removeFirst` returns `heap[0]`, moves `heap[heapSize - 1]` to index 0, decrements `heapSize`, then calls `siftDown(heap, 0, heapSize - 1, order)`.

To draw the heaps after each removal (HW 17): take the root, put the last leaf at the root, and sift it down by swapping with the smaller child.

| Algorithm | Running time |
| --- | --- |
| insertion sort | about n² (n each for n inserts) |
| quicksort | about n log n on average, n² worst case (already sorted, bad partitioner) |
| heapify | about n |
| heapsort | about n log n always: heapify plus n removals at about log n each |
| siftDown, removeFirst from a heap | about log n (the height) |

## 8. Linked data structures

A linked representation is a chain of `Node` objects, each holding `data` and a reference `next` (and `previous` if doubly linked). A **smart node** (sentinel) is an extra node with no meaningful data. It removes special cases for empty lists and for the front or end.

```java
private final class Node {
    private T data;
    private Node next;
}
```

### Stack2: singly linked, no smart node (HW 18)

Fields: `Node top`, `int length`. Convention: `length >= 0`, following `next` from `top` reaches `null` after exactly `length` nodes. Correspondence: `this` = the data in the nodes from `top` to the end.

```java
public final void push(T x) {
    Node p = new Node();
    p.data = x;
    p.next = this.top;
    this.top = p;
    this.length++;
}

public final T pop() {
    T result = this.top.data;
    this.top = this.top.next;
    this.length--;
    return result;
}
```

### Queue2: one smart node at the front

Fields: `Node preFront` (smart node), `Node rear`, `int length`. Empty queue: `preFront.next == null` and `rear == preFront`.

```java
public final void enqueue(T x) {
    Node p = new Node();
    p.data = x;
    p.next = null;
    this.rear.next = p;
    this.rear = p;
    this.length++;
}

public final T dequeue() {
    Node p = this.preFront.next;
    T result = p.data;
    this.preFront = p;        // the old first node becomes the new smart node
    this.length--;
    return result;
}
```

### List: a string with a cursor

Model: `(left: string of T, right: string of T)`. The cursor sits between left and right. Kernel methods: `addRightFront(x)`, `removeRightFront()`, `advance()`, `moveToStart()`, `leftLength()`, `rightLength()`, plus `retreat()` and `moveToFinish()` in ListWithRetreat.

**List2 / two smart nodes (HW 19):** singly linked with `preStart` and `postFinish` smart nodes, a `lastLeft` pointer to the last node of `left`, and `leftLength`, `rightLength`. Without a `previous` link, `retreat` has to restart from `preStart`.

Layered `retreat` with kernel methods only (HW 19):

```java
public void retreat() {
    int n = this.leftLength();
    this.moveToStart();
    for (int i = 0; i < n - 1; i++) {
        this.advance();
    }
}
```

**List3: doubly linked (Project 6, List with Retreat)**

```java
public final void addRightFront(T x) {
    Node p = new Node();
    Node q = this.lastLeft.next;
    p.data = x;
    p.previous = this.lastLeft;
    p.next = q;
    this.lastLeft.next = p;
    q.previous = p;
    this.rightLength++;
}

public final T removeRightFront() {
    Node p = this.lastLeft.next;
    Node q = p.next;
    this.lastLeft.next = q;
    q.previous = this.lastLeft;
    this.rightLength--;
    return p.data;
}

public final void advance()  { this.lastLeft = this.lastLeft.next;     this.leftLength++; this.rightLength--; }
public final void retreat()  { this.lastLeft = this.lastLeft.previous; this.leftLength--; this.rightLength++; }
public final void moveToStart()  { this.lastLeft = this.preStart; this.rightLength += this.leftLength; this.leftLength = 0; }
public final void moveToFinish() { this.lastLeft = this.postFinish.previous; this.leftLength += this.rightLength; this.rightLength = 0; }
```

Because both ends have smart nodes, `q` is never `null`, so no method needs an `if`. With doubly linked nodes, `retreat` takes constant time instead of time proportional to `leftLength`.

When tracing linked code, draw boxes and arrows and update one reference per line. The order of assignments matters: in `pop`, read `top.data` before moving `top`.

Tracing notation for a List value: `(<1, 2>, <3>)` means left = <1, 2> and right = <3>; the cursor is between 2 and 3.

## 9. Standard methods, aliasing, and iterators

### The three Standard methods

| Method | Contract | How it is written |
| --- | --- | --- |
| `newInstance()` | returns a new object of the **same dynamic type**, with an initial value | reflection: `this.getClass().getConstructor().newInstance()` in a try/catch |
| `clear()` | `@clears this` | `this.createNewRep();` |
| `transferFrom(source)` | `this = #source`, source gets an initial value; requires source is not null, not `this`, and the same dynamic type | copy every field from source, then `localSource.createNewRep()` |

```java
private void createNewRep() {        // shared by the constructor and clear
    this.top = null;
    this.length = 0;
}

@Override
public final void transferFrom(Stack<T> source) {
    assert source != null : "Violation of: source is not null";
    assert source != this : "Violation of: source is not this";
    assert source instanceof Stack2<?> : "Violation of: source is of dynamic type Stack2<?>";
    Stack2<T> localSource = (Stack2<T>) source;
    this.top = localSource.top;
    this.length = localSource.length;
    localSource.createNewRep();      // break the alias
}
```

The `instanceof` check can only test `Stack2<?>`, not `Stack2<T>`, because of **type erasure** (section 15). The cast is then safe because the assert already guaranteed the type.

### Aliasing and parameter passing

Java passes **references by value**. A method can change the **object** a parameter refers to, but reassigning the parameter never changes the caller's variable. Primitive values like `int` can never be changed by a call.

```java
private static void foo(NaturalNumber n, int i) {
    i = n.divideBy10();
}
NaturalNumber m = new NaturalNumber2(24601);
int x = 3;
foo(m, x);          // m = 2460 (the object changed), x = 3 (Midterm 1, 1.1)
```

Two variables that refer to the same object are **aliases**. A change through one shows through the other. That is why swap methods use `transferFrom` three times instead of reassigning parameters (`swapContext`, `swapBody` in Project 7). `Map.add(key, value)` and `Sequence.add` alias their arguments, so do not keep using an object after you add it, unless it is immutable (`String`, `Integer`).

### Iterators and for-each

```java
for (T x : c) { ... }
// is shorthand for
Iterator<T> it = c.iterator();
while (it.hasNext()) {
    T x = it.next();
    ...
}
```

Iterator contract terms: `~this.seen` and `~this.unseen`. `hasNext = (~this.unseen /= <>)`. `next` moves one entry from unseen to seen and returns a **reference** to it (`@aliases reference returned by next`).

**Course rule for a for-each loop body:** you may call only methods that **restore** x. You may **not** call any method on the collection `c`, not even one that restores it. You may **not** change x (Midterm 1, 1.10). The loop hands you aliases to the real entries, so changing them can break the collection. To change entries, use the kernel methods instead, like the dequeue-and-enqueue rotation.

**Implementing an iterator:** the kernel class returns an instance of a private **nested** class (`List2Iterator`) that implements `Iterator<T>`. Inside it, `this` is the iterator and `List2.this` is the enclosing list. Its constructor sets `this.current = List2.this.preStart.next;`, and `next` returns `current.data` then moves `current` forward. `remove` is unsupported and throws `UnsupportedOperationException`.

Iterators in the OSU components iterate over the **math model** order: front to back for a Queue, top to bottom for a Stack, in order for a BinaryTree, and in no particular order for a Set.

## 10. Tree, BL, Statement, and Program

### Tree (general trees, HW 21)

A tree is `compose(x, <t1, t2, ..., tk>)`: a root label and a **string** of subtrees, any number of them. There is no empty subtree inside a non-empty tree.

| Method | Effect |
| --- | --- |
| `newSequenceOfTree()` | an empty `Sequence<Tree<T>>` of the right kind for `assemble` |
| `assemble(root, children)` | `this = compose(root, #children)`; clears children |
| `T disassemble(children)` | requires non-empty; replaces children with the subtrees, clears `this`, returns the root |
| `size()` | number of nodes |
| secondary: `root()`, `height()`, `numberOfSubtrees()`, `subtree(i)`, `addSubtree(i, st)`, `removeSubtree(i)` |  |

```java
public static <T> int height(Tree<T> t) {
    int result = 0;
    if (t.size() > 0) {
        Sequence<Tree<T>> children = t.newSequenceOfTree();
        T root = t.disassemble(children);
        int maxChild = 0;
        for (int i = 0; i < children.length(); i++) {
            Tree<T> child = children.remove(i);
            maxChild = Math.max(maxChild, height(child));
            children.add(i, child);
        }
        result = 1 + maxChild;
        t.assemble(root, children);
    }
    return result;
}
```

### The BL language (BugsWorld)

| Piece | Values |
| --- | --- |
| Primitive instructions | `move`, `turnleft`, `turnright`, `infect`, `skip` |
| Conditions (10) | `next-is-empty`, `next-is-not-empty`, `next-is-wall`, `next-is-not-wall`, `next-is-friend`, `next-is-not-friend`, `next-is-enemy`, `next-is-not-enemy`, `random`, `true` |
| Statements | `IF c THEN block END IF`, `IF c THEN block ELSE block END IF`, `WHILE c DO block END WHILE`, a call (one identifier) |
| Program | `PROGRAM name IS` instructions `BEGIN` block `END name` |
| Instruction | `INSTRUCTION name IS` block `END name` |
| Identifier | starts with a letter, then letters, digits, or `-`; not a keyword or condition |

Instruction names must be unique and may not be a primitive name. Calls to instructions that are never defined are **not** a parse error; they are caught later, in code generation.

### Abstract syntax trees

A Statement is a tree whose labels are `(kind, condition, instruction)`. Rules for drawing one:

| Kind | Label | Children |
| --- | --- | --- |
| BLOCK | `BLOCK` | 0 or more statements, none of them a BLOCK |
| IF | `IF` + condition | exactly 1: a BLOCK |
| IF\_ELSE | `IF_ELSE` + condition | exactly 2: the THEN BLOCK, then the ELSE BLOCK |
| WHILE | `WHILE` + condition | exactly 1: a BLOCK |
| CALL | `CALL` + instruction name | none |

There is **always a BLOCK** between an IF, IF\_ELSE, or WHILE and the statements inside it, even when the block holds one statement or none. A program's body is a BLOCK, and each context entry maps an instruction name to its BLOCK.

### Statement kernel methods

| Method | Requires | Effect |
| --- | --- | --- |
| `kind()` |  | reports BLOCK, IF, IF\_ELSE, WHILE, or CALL |
| `addToBlock(pos, s)` | this is a BLOCK, s is not a BLOCK, 0 ≤ pos ≤ length | inserts s; **clears s** |
| `removeFromBlock(pos)` | BLOCK, 0 ≤ pos < length | removes and returns the sub-statement |
| `lengthOfBlock()` | BLOCK | number of sub-statements |
| `assembleIf(c, s)` / `assembleWhile(c, s)` | s is a BLOCK | **replaces** this, clears s |
| `assembleIfElse(c, s1, s2)` | both BLOCKs | replaces this, clears s1 and s2 |
| `disassembleIf(s)` / `disassembleWhile(s)` | this is IF / WHILE | s gets the block, **this is cleared** to an empty BLOCK, returns the condition |
| `disassembleIfElse(s1, s2)` | IF\_ELSE | s1 = THEN block, s2 = ELSE block, clears this |
| `assembleCall(name)` / `disassembleCall()` | name is an identifier / this is a CALL | replaces this / clears this and returns the name |

A new Statement is an empty BLOCK.

### The recursion pattern on Statement (Lab 17, HW 22 to 25)

A `switch` on `kind()` with one case per kind. Every case takes the statement apart, recurses, and puts it back.

```java
public static void renameInstruction(Statement s, String oldName,
        String newName) {
    switch (s.kind()) {
        case BLOCK: {
            for (int i = 0; i < s.lengthOfBlock(); i++) {
                Statement sub = s.removeFromBlock(i);
                renameInstruction(sub, oldName, newName);
                s.addToBlock(i, sub);
            }
            break;
        }
        case IF: {
            Statement block = s.newInstance();
            Condition c = s.disassembleIf(block);
            renameInstruction(block, oldName, newName);
            s.assembleIf(c, block);
            break;
        }
        case IF_ELSE: {
            Statement thenBlock = s.newInstance();
            Statement elseBlock = s.newInstance();
            Condition c = s.disassembleIfElse(thenBlock, elseBlock);
            renameInstruction(thenBlock, oldName, newName);
            renameInstruction(elseBlock, oldName, newName);
            s.assembleIfElse(c, thenBlock, elseBlock);
            break;
        }
        case WHILE: {
            Statement block = s.newInstance();
            Condition c = s.disassembleWhile(block);
            renameInstruction(block, oldName, newName);
            s.assembleWhile(c, block);
            break;
        }
        case CALL: {
            String name = s.disassembleCall();
            if (name.equals(oldName)) {
                name = newName;
            }
            s.assembleCall(name);
            break;
        }
        default: {
            break;
        }
    }
}
```

The same skeleton gives `countOfPrimitiveCalls` (CALL case adds 1 when the name is a primitive), `prettyPrint`, and `countCalls`. Change only what each case does.

**prettyPrint (HW 24, Lab 19):** each case prints its own lines at `offset` and calls `prettyPrint(out, offset + INDENT_SIZE)` on its blocks, with `INDENT_SIZE = 4`. Example for IF:

```java
case IF: {
    Statement block = this.newInstance();
    Condition c = this.disassembleIf(block);
    printSpaces(out, offset);
    out.println("IF " + toStringCondition(c) + " THEN");
    block.prettyPrint(out, offset + INDENT_SIZE);
    printSpaces(out, offset);
    out.println("END IF");
    this.assembleIf(c, block);
    break;
}
```

### Program

Model: `(name: IDENTIFIER, context: CONTEXT, body: BLOCK)`. CONTEXT is a map from instruction names to BLOCK statements: names are identifiers, none is a primitive, every body is a BLOCK.

| Method | Effect |
| --- | --- |
| `name()`, `setName(n)` | read and replace the name |
| `newContext()` | an empty Map of the type `swapContext` expects |
| `swapContext(c)` | exchanges the program's context with c |
| `newBody()` | an empty Statement of the type `swapBody` expects |
| `swapBody(b)` | exchanges the program's body with b |

The client pattern: get an empty object, swap it in to take the real one out, work on it, then swap it back.

```java
public static void renameInstruction(Program p, String oldName,
        String newName) {
    Map<String, Statement> ctx = p.newContext();
    p.swapContext(ctx);                          // ctx now holds the real context
    Map<String, Statement> newCtx = ctx.newInstance();
    while (ctx.size() > 0) {
        Map.Pair<String, Statement> pair = ctx.removeAny();
        String name = pair.key();
        Statement body = pair.value();
        renameInstruction(body, oldName, newName);
        if (name.equals(oldName)) {
            name = newName;
        }
        newCtx.add(name, body);
    }
    p.swapContext(newCtx);

    Statement body = p.newBody();
    p.swapBody(body);
    renameInstruction(body, oldName, newName);
    p.swapBody(body);
}
```

You cannot rename keys in place inside a for-each over the map, because that changes the collection. Build a new map instead.

**HW 25 question: `block = block.newInstance()` vs `block.clear()`.** After `newContext.add(name, block)`, the map holds a reference to that same Statement object (Map.add aliases). `block.clear()` would empty the object the map holds, wiping the instruction body you just stored. `block = block.newInstance()` makes `block` refer to a new, separate object and leaves the stored one alone.

### Program and Statement kernels (Project 7)

`Program2`: fields `String name`, `Map<String, Statement> context`, `Statement body`. `swapContext` and `swapBody` exchange **contents** with three `transferFrom` calls, never by reassigning references:

```java
public final void swapBody(Statement b) {
    Statement temp = this.body.newInstance();
    temp.transferFrom(this.body);
    this.body.transferFrom(b);
    b.transferFrom(temp);
}
```

`Statement2`: field `Tree<StatementLabel> rep`. `createNewRep` assembles a BLOCK label with no children. Every method disassembles the tree, edits the children sequence, and reassembles; assemble methods clear their arguments, disassemble methods clear `this`. See section 19 for the `addToBlock` and `disassembleIfElse` details.

## 11. Context-free grammars and tokenizing

### The BL compiler pipeline

```
string of characters --tokenizer--> string of tokens --parser--> Program object
      (source code)                    ("words")         (abstract program)
            --code generator--> string of integers (object code for the BugsWorld VM)
```

### Grammar vocabulary

A **language** is a set of strings over an alphabet. A **context-free grammar** has four parts:

| Part | Meaning | In the real-number grammar |
| --- | --- | --- |
| Non-terminal symbols | names on the left of rules | `real-const`, `exponent`, `digit-seq`, `digit` |
| Terminal symbols | symbols of the alphabet; what a finished string is made of | `.`, `E`, `+`, `-`, `0` to `9` |
| Start symbol | where every derivation begins | `real-const` |
| Rewrite rules | `A → …` means "A can be replaced by …"; `\|` means "or" | `digit-seq → digit digit-seq \| digit` |

```
real-const → digit-seq . digit-seq |
             digit-seq . digit-seq exponent |
             digit-seq . |
             digit-seq . exponent
exponent   → E digit-seq | E + digit-seq | E - digit-seq
digit-seq  → digit digit-seq | digit
digit      → 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
```

- A **derivation** starts with the start symbol and applies one rule per step (written ⇒) until only terminals remain. A string is in the language **if and only if** some derivation produces it.
- A **derivation tree** shows which rule replaced each non-terminal: the root is the start symbol, each node's children are the right side of the rule used, and the leaves, read left to right, are the string. One tree stands for many derivations that differ only in the order of steps.
- `5.E3` is in this language (`digit-seq . exponent`). `.6E10` is not, because every rule starts with a `digit-seq`.

### Ambiguity and precedence

A grammar is **ambiguous** if some string has **more than one derivation tree**. Ambiguity is bad because the tree decides the meaning.

```
expr → expr op expr | ( expr ) | digit-seq          ambiguous: 4+6*2 has two trees

expr   → expr add-op term | term                     unambiguous, with precedence
term   → term mult-op factor | factor
factor → ( expr ) | digit-seq
```

In the second grammar, `*` lives one level **deeper** (in `term`) than `+` (in `expr`), so in the tree for 4+6\*2 the multiplication sits below the addition and is done first. The rule `expr → expr add-op term` puts the repetition on the left, so operators group left to right: 10−4−3 is (10−4)−3.

### Rewriting for recursive descent

A rule like `expr → expr add-op term` is **left-recursive**: a method for `expr` would call itself first and never stop. Recursive descent uses the equivalent EBNF form with `{ }` meaning "zero or more" and `[ ]` meaning "optional":

```
expr      → term { add-op term }
term      → factor { mult-op factor }
factor    → ( expr ) | digit-seq
```

### The BL grammar (Project 8)

```
program     → PROGRAM identifier IS { instruction } BEGIN block END identifier
instruction → INSTRUCTION identifier IS block END identifier
block       → { statement }
statement   → if | while | call
if          → IF condition THEN block [ ELSE block ] END IF
while       → WHILE condition DO block END WHILE
call        → identifier
```

Things the grammar **cannot** express and the parser must check separately: the name after END matches, no duplicate instruction names, and no instruction named after a primitive.

### Tokenizing (Lab 20, HW 26)

The tokenizer turns characters into a `Queue<String>` of tokens. Tokens are maximal runs of non-whitespace characters, and the queue always ends with `Tokenizer.END_OF_INPUT` (`"### END OF INPUT ###"`), a sentinel so the parser can always look at `front()`.

| Class | Examples | Test |
| --- | --- | --- |
| keyword | `PROGRAM`, `IS`, `BEGIN`, `END`, `INSTRUCTION`, `IF`, `THEN`, `ELSE`, `WHILE`, `DO` | `Tokenizer.isKeyword` |
| condition | `next-is-empty`, `random`, `true`, … | `Tokenizer.isCondition` |
| identifier | `move`, `turn-around3` | `Tokenizer.isIdentifier`: a letter, then letters, digits, or `-`, and not a keyword or condition |
| error | anything else, like `@foo` or `1abc` | none of the above |

`nextWordOrSeparator(text, position, separators)` from Word Counter and Tag Cloud is the same idea: look at the character at `position`, then keep going while the characters are the same kind (separator or not), and return that substring.

## 12. Recursive-descent parsing (confirmed on the exam)

A recursive-descent parser has **one method per non-terminal**. Each method reads its piece from the front of the input, consumes exactly those characters or tokens, and returns or builds the result. The grammar translates into code mechanically:

| Grammar | Code |
| --- | --- |
| non-terminal `term` | call `valueOfTerm(source)` |
| terminal `(` or `THEN` | check it, then consume it: `deleteCharAt(0)` or `tokens.dequeue()` |
| `A \| B` (choice) | `if` on the next character or token to pick the branch |
| `{ X }` (zero or more) | `while` the next character or token can start an X |
| `[ X ]` (optional) | `if` the next token starts X |

Two questions decide every line: **peek or consume?** (peek with `charAt(0)` or `tokens.front()` to decide, consume when you know what it is) and **what stops a loop?** (the next item cannot start another repetition).

### Arithmetic expression evaluator (HW 28, Lab 21)

```
expr      → term { add-op term }        add-op  → + | -
term      → factor { mult-op factor }   mult-op → * | /
factor    → ( expr ) | digit-seq
digit-seq → digit { digit }             digit   → 0 | 1 | ... | 9
```

```java
// @updates source
// @requires [an expr string is a proper prefix of source]
// @ensures valueOfExpr = [value of the longest expr prefix of #source] and
//          #source = [that expr string] * source
public static int valueOfExpr(StringBuilder source) {
    int value = valueOfTerm(source);
    while (source.charAt(0) == '+' || source.charAt(0) == '-') {
        char op = source.charAt(0);
        source.deleteCharAt(0);
        int nextTerm = valueOfTerm(source);
        if (op == '+') {
            value = value + nextTerm;
        } else {
            value = value - nextTerm;
        }
    }
    return value;
}

private static int valueOfTerm(StringBuilder source) {
    int value = valueOfFactor(source);
    while (source.charAt(0) == '*' || source.charAt(0) == '/') {
        char op = source.charAt(0);
        source.deleteCharAt(0);
        int nextFactor = valueOfFactor(source);
        if (op == '*') {
            value = value * nextFactor;
        } else {
            value = value / nextFactor;
        }
    }
    return value;
}

private static int valueOfFactor(StringBuilder source) {
    int value;
    if (source.charAt(0) == '(') {
        source.deleteCharAt(0);             // (
        value = valueOfExpr(source);
        source.deleteCharAt(0);             // )
    } else {
        value = valueOfDigitSeq(source);
    }
    return value;
}

private static int valueOfDigitSeq(StringBuilder source) {
    int value = valueOfDigit(source);
    while (Character.isDigit(source.charAt(0))) {
        value = value * 10 + valueOfDigit(source);
    }
    return value;
}

private static int valueOfDigit(StringBuilder source) {
    int value = Character.digit(source.charAt(0), 10);
    source.deleteCharAt(0);
    return value;
}
```

**"Proper prefix"** means there is at least one character after the expression. That sentinel is why `charAt(0)` is always safe in the loops. The grammar gives precedence for free: `*` is evaluated deeper in the call chain than `+`. The `while` loops make operators group left to right.

### Boolean expression evaluator (HW 29)

```
bool-expr → T | F | NOT ( bool-expr ) | ( bool-expr binary-op bool-expr )
binary-op → AND | OR
```

```java
public static boolean valueOfBoolExpr(Queue<String> tokens) {
    boolean value;
    String first = tokens.dequeue();
    if (first.equals("T")) {
        value = true;
    } else if (first.equals("F")) {
        value = false;
    } else if (first.equals("NOT")) {
        tokens.dequeue();                      // (
        value = !valueOfBoolExpr(tokens);
        tokens.dequeue();                      // )
    } else {                                   // first was (
        boolean left = valueOfBoolExpr(tokens);
        String op = tokens.dequeue();
        boolean right = valueOfBoolExpr(tokens);
        tokens.dequeue();                      // )
        if (op.equals("AND")) {
            value = left && right;
        } else {
            value = left || right;
        }
    }
    return value;
}
```

The trap: never write `valueOfBoolExpr(tokens) && valueOfBoolExpr(tokens)`. Java short-circuits, so the right side would sometimes never be called, and its tokens would never be consumed. Evaluate both sides into variables first. This grammar has no `{ }`, so there is no loop and no peeking: every rule has a fixed shape, so the method never needs to look past the end of the expression.

### The BL parser (Project 8)

Every syntax check uses `Reporter.assertElseFatalError(condition, message)`, which stops at the first error. **Check each token right after you dequeue it.** That way, if the input ends early, you hit `END_OF_INPUT`, the check fails cleanly, and you never dequeue from an empty queue.

```java
// Statement1Parse1
private static void parseIf(Queue<String> tokens, Statement s) {
    tokens.dequeue();                                         // IF (precondition)
    String cond = tokens.dequeue();
    Reporter.assertElseFatalError(Tokenizer.isCondition(cond),
            "Error: expected a condition, found: " + cond);
    Condition c = parseCondition(cond);
    String then = tokens.dequeue();
    Reporter.assertElseFatalError(then.equals("THEN"),
            "Error: expected THEN, found: " + then);
    Statement thenBlock = s.newInstance();
    thenBlock.parseBlock(tokens);
    String next = tokens.dequeue();
    if (next.equals("ELSE")) {                               // [ ELSE block ]
        Statement elseBlock = s.newInstance();
        elseBlock.parseBlock(tokens);
        String end = tokens.dequeue();
        Reporter.assertElseFatalError(end.equals("END"),
                "Error: expected END, found: " + end);
        String endIf = tokens.dequeue();
        Reporter.assertElseFatalError(endIf.equals("IF"),
                "Error: expected IF, found: " + endIf);
        s.assembleIfElse(c, thenBlock, elseBlock);
    } else {
        Reporter.assertElseFatalError(next.equals("END"),
                "Error: expected ELSE or END, found: " + next);
        String endIf = tokens.dequeue();
        Reporter.assertElseFatalError(endIf.equals("IF"),
                "Error: expected IF, found: " + endIf);
        s.assembleIf(c, thenBlock);
    }
}

private static void parseWhile(Queue<String> tokens, Statement s) {
    tokens.dequeue();                                         // WHILE
    String cond = tokens.dequeue();
    Reporter.assertElseFatalError(Tokenizer.isCondition(cond),
            "Error: expected a condition, found: " + cond);
    Condition c = parseCondition(cond);
    String doKw = tokens.dequeue();
    Reporter.assertElseFatalError(doKw.equals("DO"),
            "Error: expected DO, found: " + doKw);
    Statement body = s.newInstance();
    body.parseBlock(tokens);
    String end = tokens.dequeue();
    Reporter.assertElseFatalError(end.equals("END"),
            "Error: expected END, found: " + end);
    String endWhile = tokens.dequeue();
    Reporter.assertElseFatalError(endWhile.equals("WHILE"),
            "Error: expected WHILE, found: " + endWhile);
    s.assembleWhile(c, body);
}

private static void parseCall(Queue<String> tokens, Statement s) {
    s.assembleCall(tokens.dequeue());   // precondition: front is an identifier
}

@Override
public void parse(Queue<String> tokens) {             // statement → if | while | call
    String front = tokens.front();                    // PEEK to choose
    if (front.equals("IF")) {
        parseIf(tokens, this);
    } else if (front.equals("WHILE")) {
        parseWhile(tokens, this);
    } else {
        Reporter.assertElseFatalError(Tokenizer.isIdentifier(front),
                "Error: expected a statement, found: " + front);
        parseCall(tokens, this);
    }
}

@Override
public void parseBlock(Queue<String> tokens) {        // block → { statement }
    this.clear();                                     // replaces this
    String front = tokens.front();
    while (front.equals("IF") || front.equals("WHILE")
            || Tokenizer.isIdentifier(front)) {
        Statement statement = this.newInstance();
        statement.parse(tokens);
        this.addToBlock(this.lengthOfBlock(), statement);
        front = tokens.front();
    }
}
```

`parseBlock` stops at anything that cannot start a statement (`END`, `ELSE`, `END_OF_INPUT`) and **leaves it in the queue** for its caller to check. The recursion is indirect: `parseBlock` calls `parse`, which calls `parseIf`, which calls `parseBlock` on the inner block.

```java
// Program1Parse1
private static String parseInstruction(Queue<String> tokens, Statement body) {
    tokens.dequeue();                                         // INSTRUCTION
    String name = tokens.dequeue();
    Reporter.assertElseFatalError(Tokenizer.isIdentifier(name),
            "Error: invalid instruction name: " + name);
    Reporter.assertElseFatalError(!name.equals("move") && !name.equals("turnleft")
            && !name.equals("turnright") && !name.equals("infect")
            && !name.equals("skip"),
            "Error: instruction name is a primitive: " + name);
    String is = tokens.dequeue();
    Reporter.assertElseFatalError(is.equals("IS"), "Error: expected IS, found: " + is);
    body.parseBlock(tokens);
    String end = tokens.dequeue();
    Reporter.assertElseFatalError(end.equals("END"), "Error: expected END, found: " + end);
    String endName = tokens.dequeue();
    Reporter.assertElseFatalError(endName.equals(name),
            "Error: END name " + endName + " does not match " + name);
    return name;
}

@Override
public void parse(Queue<String> tokens) {
    String program = tokens.dequeue();
    Reporter.assertElseFatalError(program.equals("PROGRAM"),
            "Error: expected PROGRAM, found: " + program);
    String name = tokens.dequeue();
    Reporter.assertElseFatalError(Tokenizer.isIdentifier(name),
            "Error: invalid program name: " + name);
    String is = tokens.dequeue();
    Reporter.assertElseFatalError(is.equals("IS"), "Error: expected IS, found: " + is);

    Map<String, Statement> context = this.newContext();
    while (tokens.front().equals("INSTRUCTION")) {           // { instruction }
        Statement body = this.newBody();
        String instr = parseInstruction(tokens, body);
        Reporter.assertElseFatalError(!context.hasKey(instr),
                "Error: duplicate instruction: " + instr);
        context.add(instr, body);
    }

    String begin = tokens.dequeue();
    Reporter.assertElseFatalError(begin.equals("BEGIN"), "Error: expected BEGIN, found: " + begin);
    Statement body = this.newBody();
    body.parseBlock(tokens);
    String end = tokens.dequeue();
    Reporter.assertElseFatalError(end.equals("END"), "Error: expected END, found: " + end);
    String endName = tokens.dequeue();
    Reporter.assertElseFatalError(endName.equals(name),
            "Error: END name " + endName + " does not match " + name);
    Reporter.assertElseFatalError(tokens.front().equals(Tokenizer.END_OF_INPUT),
            "Error: unexpected tokens after END " + name);

    this.setName(name);
    this.swapContext(context);
    this.swapBody(body);
}
```

Build everything in local variables, then put it into `this` at the end with `setName`, `swapContext`, and `swapBody`. That is how `parse` **replaces** `this`.

### Writing a new parser on the exam

1. Write down the grammar in `{ }` / `[ ]` form, with no left recursion.
2. One method per non-terminal, with the same contract shape: `@updates source`, `@requires [an X is a prefix of source]`, `@ensures [returns X's value, X removed from source]`.
3. Choice: peek at the first character or token. Repetition: a `while` whose condition is "the next item can start another one." Optional part: an `if`.
4. Literals: check them, then consume them.
5. One `return`, at the end.

## 13. Code generation and the BugsWorld virtual machine

The code generator turns a Program into a `Sequence<Integer>` of bytecodes for the BugsWorld VM. Primitive instructions take **one** slot. Every jump takes **two** slots: the jump opcode, then its target address. Addresses start at 0.

| BL | Generated code |
| --- | --- |
| primitive call | one opcode: `MOVE`, `TURNLEFT`, `TURNRIGHT`, `INFECT`, `SKIP` |
| user-defined call | the instruction's body code, **inlined** at the call |
| `IF c THEN b END IF` | `JUMP_IF_NOT_c L` · b · **L:** |
| `IF c THEN b1 ELSE b2 END IF` | `JUMP_IF_NOT_c L1` · b1 · `JUMP L2` · **L1:** b2 · **L2:** |
| `WHILE c DO b END WHILE` | **L1:** `JUMP_IF_NOT_c L2` · b · `JUMP L1` · **L2:** |
| end of the program body | `HALT` |

`JUMP_IF_NOT_c` jumps when c is **false**. When c is true it falls through into the body.

### Worked example (HW 30, Example 3)

`WHILE next-is-not-empty DO IF next-is-wall THEN turnright turnright infect ELSE infect move END IF END WHILE`

| Addr | Contents |  | Addr | Contents |
| --- | --- | --- | --- | --- |
| 0 | JUMP\_IF\_NOT\_NEXT\_IS\_NOT\_EMPTY |  | 7 | JUMP |
| 1 | 13 |  | 8 | 11 |
| 2 | JUMP\_IF\_NOT\_NEXT\_IS\_WALL |  | 9 | INFECT |
| 3 | 9 |  | 10 | MOVE |
| 4 | TURNRIGHT |  | 11 | JUMP |
| 5 | TURNRIGHT |  | 12 | 0 |
| 6 | INFECT |  | 13 | HALT |

Method: write the opcodes with blanks for jump targets, number every slot, then fill in the targets.

### The generator (HW 31): dummy, then patch

For a forward jump you do not know the target yet. Write the opcode, remember where its address slot is, put a placeholder there, generate the body, then patch the slot with `cp.length()`.

```java
case IF: {
    Statement b = s.newInstance();
    Condition c = s.disassembleIf(b);
    cp.add(cp.length(), conditionalJump(c).byteCode());
    int jump = cp.length();
    cp.add(cp.length(), 0);                    // placeholder
    generateCodeForStatement(b, context, cp);
    cp.replaceEntry(jump, cp.length());        // patch: jump past the body
    s.assembleIf(c, b);
    break;
}
case WHILE: {
    Statement b = s.newInstance();
    Condition c = s.disassembleWhile(b);
    int loopStart = cp.length();
    cp.add(cp.length(), conditionalJump(c).byteCode());
    int jumpToEnd = cp.length();
    cp.add(cp.length(), 0);
    generateCodeForStatement(b, context, cp);
    cp.add(cp.length(), Instruction.JUMP.byteCode());
    cp.add(cp.length(), loopStart);            // backward jump: known already
    cp.replaceEntry(jumpToEnd, cp.length());
    s.assembleWhile(c, b);
    break;
}
```

IF\_ELSE needs two placeholders: patch the first right before generating the ELSE code, and the second after it.

**CALL of a user-defined instruction:** remove it from the context, generate its body, then add it back. That single `hasKey` check catches **undefined** instructions (never in the context) and **recursion** (temporarily removed while its own body is being generated), and it avoids aliasing the body.

```java
Reporter.assertElseFatalError(context.hasKey(inst),
        "Error: instruction \"" + inst + "\" is undefined or recursive");
Map.Pair<String, Statement> def = context.remove(inst);
generateCodeForStatement(def.value(), context, cp);
context.add(def.key(), def.value());
```

### The interpreter: nextPrimitiveInstructionAddress (HW 30)

```java
public static int nextPrimitiveInstructionAddress(int[] cp, CellState wbs,
        int pc) {
    int address = pc;
    while (!isPrimitiveInstructionByteCode(cp[address])) {
        if (cp[address] == Instruction.JUMP.byteCode()) {
            address = cp[address + 1];
        } else if (conditionalJumpCondition(wbs, cp[address])) {
            address = address + 2;                 // condition true: fall through
        } else {
            address = cp[address + 1];             // condition false: jump
        }
    }
    return address;
}
```

`conditionalJumpCondition` returns the **condition's value**, not "should I jump." `HALT` counts as a primitive, which is what stops the loop at the end of a program. On Example 3 with a wall ahead and pc = 0, the result is 4 (TURNRIGHT); with an empty cell ahead, 13 (HALT).

## 14. Interfaces, kernel design, Javadoc, and packages

An interface describes **what** a component does; a class describes **how**. Interfaces are a **compile-time** construct: the compiler uses declared types to check code, and only object types exist at run time.

### What can go in a Java interface

| Allowed | Not allowed |
| --- | --- |
| instance method headers (implicitly `public abstract`) | instance variables |
| `static final` constants | constructors |
| `extends` one or more other interfaces |  |
| (Java also allows default and static methods with bodies, but the course does not use them: they put implementation into a client view) |  |

A variable's **declared** type can be an interface; its **object** type never can, because you cannot write `new` on an interface. `interface I extends I1, I2` (interfaces extend interfaces); `class C implements I` (classes implement interfaces); `class C extends D` (one superclass only).

### Kernel design guidelines

The kernel interface defines the math model, the constructor contracts, and the kernel methods. Kernel methods should be:

1. **Minimal:** none can be written using the others.
2. **Functionally complete:** enough to give a variable any allowed value, and to find out any variable's value.
3. **Powerful enough** for a client to implement `equals` and `toString` and to **check every kernel method's precondition** (for example, `length()` lets you check `dequeue`'s `this /= <>`).

The enhanced interface holds everything else, each method layered on the kernel.

### WaitingLine (HW 32 to 33): the full design

```
@mathsubtypes
  WAITING_LINE_MODEL is string of T
    exemplar s
    constraint |s| = |entries(s)|          (no duplicates)
@mathmodel type WaitingLineKernel is modeled by WAITING_LINE_MODEL
@initially ():  ensures this = <>

addToLine(x)       @updates this  @requires x is not in entries(this)  @ensures this = #this * <x>
removeNext()       @updates this  @requires this /= <>                 @ensures #this = <removeNext> * this
length()                                                                @ensures length = |this|

removeEntry(x)     @updates this  @requires x is in entries(this)
   @ensures there exists a, b: string of T
            (#this = a * <x> * b and this = a * b and removeEntry = x)
positionOfEntry(x) @requires x is in entries(this)
   @ensures there exists a, b: string of T (this = a * <x> * b and positionOfEntry = |a|)
```

Why a **string**, not a set: order is what makes FIFO and position possible. Why `@requires` instead of a check: design by contract, so the caller guarantees it. Why the `removeEntry` ensures uses `a * <x> * b` instead of sets: a set version would allow the other entries to be reshuffled. `positionOfEntry` restores `this`, even if its implementation moves entries around inside, because a contract describes what the caller sees.

The secondary class: `public abstract class WaitingLineSecondary<T> implements WaitingLine<T>`. "Looks only" methods (`front`, `positionOfEntry`) use the iterator. "Changes" methods (`removeEntry`) move every entry through a temp line with `removeNext` and `addToLine`, then `transferFrom`.

### Javadoc tags

| Standard (checked by Checkstyle) | OSU custom: contracts | OSU custom: types and classes |
| --- | --- | --- |
| `@param`, `@return`, `@throws`, `@author` | `@requires`, `@ensures`, `@updates`, `@replaces`, `@clears`, `@restores`, `@aliases`, `@decreases` | `@mathmodel`, `@mathsubtypes`, `@mathdefinitions`, `@initially`, `@iterator`, `@convention`, `@correspondence` |

### Packages

A package groups related interfaces and classes (`components.queue`). It provides logical structure, a **namespace** (two classes can share a name in different packages), and package-private access. The file must sit in a matching folder. One `package` line at most, at the top; `import components.standard.Standard;` brings a name into scope. A file with no `package` line is in the unnamed default package.

## 15. Common methods: equals, hashCode, toString

`Object` provides defaults based on **references**: `equals` is `==`, `hashCode` comes from the reference, and `toString` prints something like `Queue1L@1b6d3586`. A component whose value is its math model must override all three in the secondary class, layered on kernel methods, so they behave the same for every kernel class.

### equals(Object obj)

The parameter must be exactly `Object`. Writing `equals(Queue<T> q)` **overloads** instead of overriding, and `HashSet`, `assertEquals`, and friends will keep calling the reference version.

```java
@Override
public final boolean equals(Object obj) {
    if (obj == this) {                       // 1. same object
        return true;
    }
    if (obj == null) {                       // 2. null is never equal
        return false;
    }
    if (!(obj instanceof Queue<?>)) {         // 3. wrong type
        return false;
    }
    Queue<?> q = (Queue<?>) obj;              // 4. compare math values
    if (this.length() != q.length()) {
        return false;
    }
    Iterator<T> it1 = this.iterator();
    Iterator<?> it2 = q.iterator();
    while (it1.hasNext()) {
        T x1 = it1.next();
        Object x2 = it2.next();
        if (!x1.equals(x2)) {
            return false;
        }
    }
    return true;
}
```

(The course slides allow several returns in `equals` because each filter step is an early exit.)

The check uses the **interface** type (`Queue<?>`), not the class, so a `Queue1L` and a `Queue2` holding the same entries are equal. For a Set or Map, equality must **ignore order**: check the sizes, then check that every element of one is contained in the other.

### Type erasure and `<?>`

Generic type arguments exist only at compile time; at run time, `Queue<String>` and `Queue<Integer>` are both just `Queue`. So `obj instanceof Queue<T>` does not compile, and `Queue<?>` ("a Queue of some unknown type") is the most you can check. A consequence: an empty `Queue<String>` equals an empty `Queue<Integer>`.

### The equals contract

| Property | Meaning |
| --- | --- |
| reflexive | `x.equals(x)` is true |
| symmetric | `x.equals(y)` exactly when `y.equals(x)` |
| transitive | x equals y and y equals z means x equals z |
| consistent | the same answer each call while nothing changes |
| null | `x.equals(null)` is false |

### hashCode

The one hard rule: **if `x.equals(y)` then `x.hashCode() == y.hashCode()`**. Unequal objects may share a hash code. It should be fast, so the OSU components hash only the first couple of entries.

```java
@Override
public int hashCode() {
    final int samples = 2;
    final int a = 37;
    final int b = 17;
    int result = 0;
    int n = 0;
    Iterator<T> it = this.iterator();
    while (n < samples && it.hasNext()) {
        n++;
        T x = it.next();
        result = a * result + b * x.hashCode();
    }
    return result;
}
```

If you override `equals` without `hashCode`, two equal objects can land in different buckets of a `HashSet` or `HashMap`, and lookups fail.

### toString

Returns the math-model value: `<1,2,3>` for a Queue, `{1,2}` for a Set. Use a `StringBuilder` and the iterator.

### Comparators and consistency with equals (Tag Cloud)

`compare(a, b)` should return 0 exactly when `a.equals(b)`. Sorted collections like `TreeSet` decide duplicates with the comparator, so an inconsistent comparator silently drops elements. For `Map.Entry`, equality compares key **and** value, so a word comparator needs a final tie-breaker on the count:

```java
int result = e1.getKey().compareToIgnoreCase(e2.getKey());
if (result == 0) {
    result = e1.getKey().compareTo(e2.getKey());
}
if (result == 0) {
    result = Integer.compare(e1.getValue(), e2.getValue());
}
return result;
```

## 16. Java Collections Framework (JCF)

The biggest idea: **OSU components use preconditions; JCF is defensive.** OSU says "the caller must make sure the key is new." Java's `put` handles both cases, and bad calls throw exceptions or return special values like `false` or `null`.

### Interfaces and classes

| Interface | Common classes | Like the OSU |
| --- | --- | --- |
| `Collection<E>` | the root interface |  |
| `List<E>` | `ArrayList` (fast `get`), `LinkedList` (fast add and remove at the ends) | `Sequence` |
| `Set<E>` | `HashSet` (no order), `TreeSet` (sorted, uses compareTo or a Comparator) | `Set` |
| `Queue<E>`, `Deque<E>` | `LinkedList`, `ArrayDeque` | `Queue`, `Stack` |
| `Map<K, V>` | `HashMap`, `TreeMap` (sorted keys) | `Map` |

Declare with the interface, construct with a class: `List<String> names = new ArrayList<>();`

### OSU vs. JCF, method by method

| Task | OSU | Java |
| --- | --- | --- |
| add to a set | `add` requires x not in the set, so check `contains` first | `add` returns `false` if already there; no check needed |
| count in a map | `hasKey`, then `remove` and `add`, or `replaceValue` | `map.put(k, map.getOrDefault(k, 0) + 1)` or `merge(k, 1, Integer::sum)` |
| look up a key | `value(k)` requires the key | `get(k)` returns `null` if missing |
| add a pair | `add(k, v)` requires k is new | `put(k, v)` adds or replaces, returns the old value |
| queue | `enqueue`, `dequeue` (requires non-empty) | `add`/`remove`/`element` throw; `offer`/`poll`/`peek` return `false`/`null` |
| list position | `entry(i)` requires a valid i | `get(i)` throws `IndexOutOfBoundsException` |
| sort | SortingMachine or `Queue.sort(order)` | `list.sort(comparator)` or `Collections.sort(list)` |
| copy-and-clear | `transferFrom` | `addAll` then `clear` |

### Optional operations

Some JCF interface methods are **optional**: an implementation may not support them and throws `UnsupportedOperationException` instead. Examples: any change to `Collections.unmodifiableList(...)` or `List.of(...)`, or `add` on a fixed-size `Arrays.asList` list. That is why contracts in the JCF homework require that the collection supports all optional operations. OSU components have no optional operations.

### Views vs. copies

`map.entrySet()`, `map.keySet()`, `map.values()`, and `list.subList(i, j)` are **views**: windows onto the original. Changing through a view changes the original. `new ArrayList<>(view)` makes an independent copy.

### Changing a collection while iterating

| Change | OSU iterator | Java iterator |
| --- | --- | --- |
| change a **map value** | not allowed: remove into a temp map, fix, `transferFrom` | allowed: `entry.setValue(...)`, since it is not structural |
| change a **set element** or map key | not allowed | not allowed either: the hash bucket would be wrong; remove with `it.remove()`, change, re-add |
| add or remove through the collection | not allowed | throws `ConcurrentModificationException`; use `it.remove()` |

```java
// HW 35: OSU map, raise salaries of names starting with initial
components.map.Map<String, Integer> temp = map.newInstance();
while (map.size() > 0) {
    components.map.Map.Pair<String, Integer> p = map.removeAny();
    int salary = p.value();
    if (p.key().length() > 0 && p.key().charAt(0) == initial) {
        salary = salary + salary * raisePercent / 100;
    }
    temp.add(p.key(), salary);
}
map.transferFrom(temp);

// Same thing with java.util.Map
for (java.util.Map.Entry<String, Integer> e : map.entrySet()) {
    if (e.getKey().length() > 0 && e.getKey().charAt(0) == initial) {
        int salary = e.getValue();
        e.setValue(salary + salary * raisePercent / 100);
    }
}

// HW 35: java.util.Set of NaturalNumber, increment every element
java.util.Set<NaturalNumber> temp = new java.util.HashSet<>();
java.util.Iterator<NaturalNumber> it = set.iterator();
while (it.hasNext()) {
    NaturalNumber n = it.next();
    it.remove();          // out of the set BEFORE changing it
    n.increment();
    temp.add(n);
}
set.addAll(temp);
```

Multiply before dividing: `salary * raisePercent / 100`, because `raisePercent / 100` is 0 in integer math.

### Choosing a collection (HW 34)

| Task | OSU | Java |
| --- | --- | --- |
| pick a random employee | `Sequence` + `entry(random index)` | `List` + `get(random.nextInt(size()))` |
| unique first names | `Set` (check `contains` before `add`) | `Set` (`add` returns false on a duplicate) |
| count each first name | `Map<String, Integer>` | `Map<String, Integer>` with `getOrDefault` |
| first-come waiting list | `Queue` (or your WaitingLine) | `Queue` with `offer` and `poll` |

`Set.removeAny` in OSU is **arbitrary**, not random, so it is the wrong tool for a fair random pick.

### Comparable vs. Comparator

`Comparable<T>` is implemented by the element type itself (`String`, `Integer`): `a.compareTo(b)`, the "natural order." `Comparator<T>` is a separate object: `order.compare(a, b)`, so you can sort the same type many ways. Both return negative, zero, or positive.

## 17. Java I/O and exceptions

### Streams are built by wrapping

Each `java.io` class adds one feature to the one inside it (the decorator pattern):

| Reading | Writing |
| --- | --- |
| `FileReader(name)`: opens the file, reads characters | `FileWriter(name)`: opens or creates the file |
| `BufferedReader(...)`: reads in chunks; adds `readLine()` | `BufferedWriter(...)`: writes in chunks |
| keyboard: `new BufferedReader(new InputStreamReader(System.in))` | `PrintWriter(...)`: adds `print`/`println`; **never throws**; check `checkError()` |

| OSU | java.io |
| --- | --- |
| `new SimpleReader1L(name)` | `new BufferedReader(new FileReader(name))` |
| `while (!in.atEOS()) { line = in.nextLine(); }` | `String line = in.readLine(); while (line != null) { ...; line = in.readLine(); }` |
| `new SimpleWriter1L(name)` | `new PrintWriter(new BufferedWriter(new FileWriter(name)))` |
| no exceptions to handle | `IOException` from opening, reading, and closing |

`readLine()` returns `null` at end of file, so you read **before** the loop and again at the **end** of each pass.

### Exceptions

```
Throwable
├── Error                    (serious; don't catch: OutOfMemoryError, AssertionError)
└── Exception
    ├── IOException, FileNotFoundException, ...      CHECKED
    └── RuntimeException                              UNCHECKED
        ├── NullPointerException
        ├── IndexOutOfBoundsException
        ├── NumberFormatException
        └── UnsupportedOperationException, ConcurrentModificationException
```

|  | Checked | Unchecked |
| --- | --- | --- |
| Examples | `IOException` | `NumberFormatException`, `NullPointerException` |
| Must catch or declare? | **yes**, or it does not compile | no |
| Usually means | the outside world failed: missing file, full disk | a programming mistake or bad data |

Handle or declare: either catch it with `try`/`catch`, or add `throws IOException` to the method header so the caller must deal with it. Catch blocks are checked top to bottom, so catch the more specific type first (`FileNotFoundException` before `IOException`). A `finally` block always runs, whether or not an exception happened.

```java
// java.io copy with every IOException handled (HW 36 Part 3, Lab 26)
public static void main(String[] args) {
    BufferedReader in;
    try {
        in = new BufferedReader(new FileReader(args[0]));
    } catch (IOException e) {
        System.err.println("Error opening input file: " + args[0]);
        return;
    }
    PrintWriter out;
    try {
        out = new PrintWriter(new BufferedWriter(new FileWriter(args[1])));
    } catch (IOException e) {
        System.err.println("Error opening output file: " + args[1]);
        try {
            in.close();
        } catch (IOException e2) {
            System.err.println("Error closing input file");
        }
        return;
    }
    try {
        String line = in.readLine();
        while (line != null) {
            out.println(line);
            line = in.readLine();
        }
    } catch (IOException e) {
        System.err.println("Error reading input file: " + args[0]);
    }
    try {
        in.close();
    } catch (IOException e) {
        System.err.println("Error closing input file");
    }
    out.close();
    if (out.checkError()) {
        System.err.println("Error writing output file: " + args[1]);
    }
}
```

One `try` per step that can fail, so each error message says **what** failed. Close the input if the output fails to open, so it does not leak.

**try-with-resources** closes automatically:

```java
try (BufferedReader in = new BufferedReader(new FileReader(name))) {
    ...
} catch (IOException e) {
    System.err.println("Error reading " + name);
}
```

**Parsing user input:** `Integer.parseInt("abc")` throws `NumberFormatException` (unchecked). Catch it to re-prompt (Tag Cloud 2).

**Command-line arguments:** `args[0]`, `args[1]`; check `args.length` first, or you get `ArrayIndexOutOfBoundsException`. `java.io.File` checks a path without opening it: `exists()`, `isFile()`, `isDirectory()`, `canRead()`.

**Filter lab (Lab 26):** read the filter strings into a `Set<String>` once, then write a line only if `line.contains(s)` for some s. Arguments: input, output, filter file.

## 18. Java loose ends

### Static vs. instance members (HW 37, Email Accounts)

|  | Instance member | Static member |
| --- | --- | --- |
| How many copies | one per object | **one for the whole class**, shared |
| Accessed with | `this.field`, `obj.method()` | `ClassName.field`, `ClassName.method()` |
| Can use `this`? | yes | **no**: there is no current object |
| Can use instance fields? | yes | only through an object reference |

Email accounts need a **static** counter per last name, because each new account must know which numbers earlier accounts already took:

```java
public final class EmailAccount1 implements EmailAccount {
    private static Map<String, Integer> lastNumberUsed = new HashMap<>();  // shared
    private final String firstName;      // one per account
    private final String lastName;
    private final String emailAddress;

    public EmailAccount1(String firstName, String lastName) {
        this.firstName = firstName;
        this.lastName = lastName;
        String key = lastName.toLowerCase();
        int number = 1;
        if (lastNumberUsed.containsKey(key)) {
            number = lastNumberUsed.get(key) + 1;
        }
        lastNumberUsed.put(key, number);
        this.emailAddress = key + "." + number + "@osu.edu";
    }

    public String name() { return this.firstName + " " + this.lastName; }
    public String emailAddress() { return this.emailAddress; }
    public String toString() {
        return "Name: " + this.name() + ", Email: " + this.emailAddress();
    }
}
```

"Gray", "GRAY", and "gray" share one counter because the key is lowercased, while `name()` keeps the original casing.

### Access modifiers

| Modifier | Same class | Same package | Subclass | Everywhere |
| --- | --- | --- | --- | --- |
| `private` | yes | no | no | no |
| (none: package-private) | yes | yes | no | no |
| `protected` | yes | yes | yes | no |
| `public` | yes | yes | yes | yes |

Course style: fields are `private`; kernel classes' methods are `public`; helpers are `private static`; test fixture hooks are `protected`.

### final

| On a | Means |
| --- | --- |
| local variable or field | assigned once. For a reference, the **reference** cannot change, but the object it points to still can: `final Queue<T> q` can still `enqueue` |
| method | cannot be overridden in a subclass (kernel methods are `public final`) |
| class | cannot be extended (`public final class EmailAccount1`, utility classes) |

`static final` = a constant: `private static final int INDENT_SIZE = 4;`

### Nested classes

| Kind | Declared as | Has an enclosing object? | Course example |
| --- | --- | --- | --- |
| static nested | `private static class StringLT implements Comparator<String>` | no | comparators in tests and Tag Cloud |
| inner (non-static) | `private final class Node`, `private final class List2Iterator` | yes: can use `List2.this` and the outer class's `T` | linked nodes, iterators |

`Node` is an inner class so it can use the outer class's type parameter `T`. A comparator does not need an outer object, so it is static.

### Other loose ends

- `assert` checks preconditions only when the JVM runs with `-ea`. A failed assert throws `AssertionError`, which is an `Error`, not an `Exception`.
- A utility class (`main` program, all static methods) has a `private` constructor so no one can instantiate it.
- `==` on objects compares references; use `.equals` for values. `==` is fine for primitives and `char`.
- `Integer` values are immutable, so sharing them between collections is safe. Unboxing a `null` `Integer` throws `NullPointerException`.

## 19. Your weak spots: fix these first

These come from your graded Midterm 1 (89/100) and from bugs in your own homework and project files. Each one is the kind of mistake that costs points on the final.

| Where | What went wrong | The fix |
| --- | --- | --- |
| Midterm 1, 2.1c (−2) | Marked `s = <4, 9, 8, 2, 8>` valid | `\|s\| = \|entries(s)\|` means **no duplicates**. Check every clause of `@requires` |
| Midterm 1, 3.4 (−3) | `contains` popped without checking for an empty stack | Check `length() > 0` before `pop`, `top`, `dequeue`, `front`, `disassemble` |
| Midterm 1, 4.3 (−6) | Kernel `flip` on two stacks used Sequence-style methods and a loop | Kernel means work on the fields: swap `left` and `right` (section 4) |
| HW 13, `copy` | Never reassembled `t`; called `left.copy()` | Always end with `t.assemble(root, left, right)`; call static methods as `copy(left)` |
| HW 14, `isInTree` | Searched right when the root was bigger than x; never reassembled | Root bigger than x means go **left**; reassemble before returning |
| HW 1c | Called a precondition violation a "runtime error" | A broken `@requires` means the behavior is **undefined**: anything can happen, including nothing visible |
| Project 7 | `removeFromBlock` lost its `return s;` | Every non-void path must return; one `return` at the end |
| Project 8 | (worth remembering) | Check each token **right after** dequeuing it |
| HW 29 | (the trap) | Never call a parser inside `&&` or `\|\|`: evaluate both sides first |

### Statement2 details that are easy to forget

- `addToBlock(pos, s)`: disassemble `this.rep`, `children.add(pos, s.rep)`, reassemble with the **same** label, then `s.createNewRep()` so `s` and `this` do not share a tree.
- `disassembleIfElse(s1, s2)`: `s1.rep = children.remove(0)`, then `s2.rep = children.remove(0)`. The second index is 0 too, because the ELSE block shifts down after the first remove.
- `disassembleCall()`: read `this.rep.root().instruction` **before** `createNewRep()`.
- Assemble methods clear their arguments; disassemble methods clear `this`.

### Habits for the exam

1. Before writing code, list the methods you are allowed to use.
2. Every recursive method: base case first, `result` variable, one `return` at the end.
3. Every method that takes something apart puts it back together before returning.
4. In tracing tables, use the course punctuation: `<1, 2>` for strings, `{1, 2}` for sets, `(true, ≤, {3, 1})` for tuples, and `{("a", 1), ("b", 2)}` for maps.
5. For contract questions, write out the values of `a`, `b`, and every other quantified variable. That is where partial credit lives.
