/**
 * "Python from zero": the club's first course, for members who have never coded.
 * Same format as shared/courses.js. Six short steps, one idea each (print,
 * variables, input, if, loops, lists). Every step explains with a runnable
 * example in the body, then asks for a small exercise that is auto-checked:
 * output must match exactly, with no trailing spaces on any line.
 */

export default [
  {
    slug: 'python-from-zero',
    track: 'cp',
    title: 'Python from zero',
    level: 'Beginner',
    minutes: 30,
    blurb: 'Never coded? Start here. Six short steps: print, variables, input, if, loops and lists. Your code runs in this page.',
    steps: [
      {
        id: 'print',
        kind: 'code',
        title: 'Print something',
        body: `A program is a list of instructions the computer follows from top to bottom. The first instruction to learn is \`print\`, which shows text on the screen.

\`\`\`python
print("Hello, world")
print("I can code")
\`\`\`

That shows two lines, one per \`print\`. Text goes inside quotes. Numbers do not need them: \`print(2 + 3)\` shows \`5\`.

Your turn: print the line \`Hello, club\` and then, on a second line, the answer to \`6 * 7\`.`,
        starter: `# print the two lines\n`,
        cases: [{ stdin: '', stdout: 'Hello, club\n42' }],
        solution: `print("Hello, club")\nprint(6 * 7)\n`,
      },
      {
        id: 'variables',
        kind: 'code',
        title: 'Variables hold values',
        body: `A **variable** is a name for a value, so you can use it again. Use \`=\` to store a value, then use the name.

\`\`\`python
price = 4
count = 3
total = price * count
print(total)        # shows 12
\`\`\`

Read \`=\` as "store". It does not mean "equals" like in math. Text works too: \`name = "Sam"\`. With f-strings you can drop variables into a sentence:

\`\`\`python
print(f"{name} bought {count} tickets")
\`\`\`

Your turn: a movie ticket costs 9 dollars and you buy 4. Store both in variables, then print \`Total: 36\` using an f-string.`,
        starter: `price = 9\ncount = 4\n# print the total with an f-string\n`,
        cases: [{ stdin: '', stdout: 'Total: 36' }],
        solution: `price = 9\ncount = 4\nprint(f"Total: {price * count}")\n`,
      },
      {
        id: 'input',
        kind: 'code',
        title: 'Ask for input',
        body: `\`input()\` reads one line that someone typed. In contests and in this course the lines come from the test, but it works the same as typing.

\`\`\`python
name = input()
print(f"Hi, {name}")
\`\`\`

\`input()\` always gives you **text**. To do math, convert it with \`int()\` (whole numbers):

\`\`\`python
age = int(input())
print(age + 1)
\`\`\`

Your turn: read a whole number and print its double. For input \`21\`, print \`42\`.`,
        starter: `n = int(input())\n# print n doubled\n`,
        cases: [
          { stdin: '21\n', stdout: '42' },
          { stdin: '0\n', stdout: '0' },
          { stdin: '-4\n', stdout: '-8' },
        ],
        solution: `n = int(input())\nprint(n * 2)\n`,
      },
      {
        id: 'if',
        kind: 'code',
        title: 'Decide with if',
        body: `\`if\` runs some lines only when a condition is true. The lines that belong to it are **indented** (four spaces). \`else\` covers everything else.

\`\`\`python
score = int(input())
if score >= 50:
    print("pass")
else:
    print("try again")
\`\`\`

Comparisons you can use: \`==\` (equal), \`!=\` (not equal), \`<\`, \`>\`, \`<=\`, \`>=\`. Note \`==\` has two equals signs, because a single \`=\` already means "store".

Your turn: read a whole number. Print \`even\` if it is even and \`odd\` if not. The remainder operator \`n % 2\` gives 0 for even numbers.`,
        starter: `n = int(input())\n# print even or odd\n`,
        cases: [
          { stdin: '4\n', stdout: 'even' },
          { stdin: '7\n', stdout: 'odd' },
          { stdin: '0\n', stdout: 'even' },
        ],
        solution: `n = int(input())\nif n % 2 == 0:\n    print("even")\nelse:\n    print("odd")\n`,
      },
      {
        id: 'loops',
        kind: 'code',
        title: 'Repeat with loops',
        body: `A **loop** repeats lines for you. \`for i in range(n)\` runs its indented lines n times, with \`i\` counting 0, 1, 2 and so on.

\`\`\`python
for i in range(3):
    print("hi")        # shows hi three times
\`\`\`

Loops are how programs add things up:

\`\`\`python
total = 0
for i in range(1, 4):  # 1, 2, 3 (the end is not included)
    total = total + i
print(total)           # shows 6
\`\`\`

Your turn: read a number n and print the sum of 1 + 2 + ... + n. For \`5\`, print \`15\`.`,
        starter: `n = int(input())\ntotal = 0\n# loop from 1 to n, adding each number\nprint(total)\n`,
        cases: [
          { stdin: '5\n', stdout: '15' },
          { stdin: '1\n', stdout: '1' },
          { stdin: '100\n', stdout: '5050' },
        ],
        solution: `n = int(input())\ntotal = 0\nfor i in range(1, n + 1):\n    total += i\nprint(total)\n`,
      },
      {
        id: 'lists',
        kind: 'code',
        title: 'Keep many values in a list',
        body: `A **list** holds many values in order. Square brackets make one, and \`len\` tells you how long it is.

\`\`\`python
scores = [70, 85, 60]
print(scores[0])        # 70, counting starts at 0
scores.append(90)       # add to the end
print(len(scores))      # 4
for s in scores:
    print(s)
\`\`\`

A very common contest line reads many numbers at once: \`nums = list(map(int, input().split()))\` turns \`3 9 2\` into \`[3, 9, 2]\`. Then \`sum(nums)\`, \`max(nums)\` and \`min(nums)\` work on it.

Your turn: the input is one line of whole numbers separated by spaces. Print the largest one, then on the next line how many numbers there were. For \`3 9 2\`, print \`9\` then \`3\`.`,
        starter: `nums = list(map(int, input().split()))\n# print the largest, then how many\n`,
        cases: [
          { stdin: '3 9 2\n', stdout: '9\n3' },
          { stdin: '-5 -2 -8 -1\n', stdout: '-1\n4' },
          { stdin: '42\n', stdout: '42\n1' },
        ],
        solution: `nums = list(map(int, input().split()))\nprint(max(nums))\nprint(len(nums))\n`,
      },
    ],
  },
];
