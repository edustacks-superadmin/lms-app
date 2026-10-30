const { saveUnitContent, prisma } = require('./save_unit_helper');

const comprehensiveUnit9 = {
    title: "Unit 9: Logical Reasoning, Analytical Ability & Logical Interpretation — Comprehensive eNotes",
    subject: "APPSC General Studies & Mental Ability",
    version: "2026.2 (Comprehensive Edition)",
    headings: [
        {
            id: "u9-topic-1",
            heading: "1. Deductive Logic, Syllogisms & Critical Reasoning (Assumptions, Arguments)",
            tag: "Verbal Logic • High-Yield",
            readTime: "22 mins",
            keyTakeaways: [
                "Categorical Propositions: Universal Affirmative (A: 'All S are P'), Universal Negative (E: 'No S is P'), Particular Affirmative (I: 'Some S are P'), Particular Negative (O: 'Some S are not P').",
                "Venn Diagram Method for Syllogisms: Draw minimum overlapping circles for statements; a conclusion is valid only if it holds true in all possible Venn diagrams.",
                "Either-Or Complementary Pairs in Syllogisms: (I + O) or (A + O) or (I + E); both conclusions must be independently false/doubtful and share the exact same subject and predicate.",
                "Statement & Assumptions: An assumption is an unstated premise taken for granted by the speaker. Valid assumptions must be directly linked to the statement without far-fetched leaps.",
                "Statement & Arguments: Strong arguments must be both important and realistic (backed by constitutional principles, empirical evidence, or supreme welfare); weak arguments rely on emotion, bias, or mere opinions."
            ],
            summary: "Comprehensive guide to deductive syllogistic rules, Venn diagram validation techniques, critical reasoning fallacies, and decision-making logic.",
            content: `## 1. Deductive Syllogisms & Critical Verbal Reasoning

Logical reasoning evaluates the candidate's ability to deduce valid conclusions from given premises, evaluate assumptions, and distinguish strong logical arguments from fallacies.

### 1.1 The Classical Square of Opposition & Categorical Propositions
Every formal syllogism is constructed from combinations of four fundamental proposition types:

| Type Code | Formal Structure | Quantity & Quality | Distribution of Terms |
|---|---|---|---|
| **A** | **All S are P** | Universal Affirmative | Subject ($S$) is **Distributed**; Predicate ($P$) is **Undistributed**. |
| **E** | **No S is P** | Universal Negative | Both Subject ($S$) and Predicate ($P$) are **Distributed**. |
| **I** | **Some S are P** | Particular Affirmative | Neither Subject ($S$) nor Predicate ($P$) is **Distributed**. |
| **O** | **Some S are not P** | Particular Negative | Subject ($S$) is **Undistributed**; Predicate ($P$) is **Distributed**. |

#### The Golden Rules of Syllogistic Inference
1. **Rule of Negatives**: If both premises are negative ($E$ or $O$), **no valid conclusion follows**.
2. **Rule of Particulars**: If both premises are particular ($I$ or $O$), **no valid conclusion follows**.
3. **Affirmative Yields Affirmative**: If both premises are affirmative ($A$ or $I$), the conclusion must be **affirmative**.
4. **Negative Yields Negative**: If one premise is negative, the conclusion must be **negative**.
5. **Distribution Rule**: No term can be distributed in the conclusion unless it was distributed in the premises.
6. **Middle Term Distribution**: The Middle Term (the term common to both premises) must be distributed at least once in the premises.

### 1.2 Either-Or Complementary Pairs
In multi-statement questions, the condition **"Either Conclusion I or II follows"** is satisfied if and only if:
1. Both conclusions contain the **exact same subject and predicate**.
2. Both conclusions are **doubtful / individually false** based on the basic Venn diagram.
3. The two conclusions form a recognized **complementary pair**:
   - **Some + No** ($I + E$)
   - **All + Some not** ($A + O$)
   - **Some + Some not** ($I + O$)
   - *(Note: 'All + No' ($A + E$) does NOT form a valid either-or pair!)*

### 1.3 Critical Reasoning: Assumptions, Arguments & Courses of Action
- **Statement and Assumptions**:
  - An assumption is something supposed or taken for granted before making the statement.
  - *Golden Rule*: An assumption is **valid** if the statement would fail or make no sense without it. Never assume anything that goes beyond the factual scope of the statement.
- **Statement and Strong vs. Weak Arguments**:
  - **Strong Argument**: Directly addresses the central issue; supported by logical facts, constitutional mandates, or demonstrated social outcomes.
  - **Weak Argument**: Superfluous, based on emotional appeals, traditions without merit, or personal comparisons.
- **Statement and Courses of Action**:
  - The proposed course of action must be a **feasible, practical, and proportionate** administrative step to solve or mitigate the problem without creating worse secondary crises.`
        },
        {
            id: "u9-topic-2",
            heading: "2. Analytical Puzzles & Seating Arrangements (Linear, Circular, Floor, Grid)",
            tag: "Puzzles & Arrangements • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "Circular Seating Facing Centre: Left = Clockwise rotation; Right = Anticlockwise rotation.",
                "Circular Seating Facing Outward: Left = Anticlockwise rotation; Right = Clockwise rotation (exactly reversed).",
                "Linear Seating Arrangements: Facing North: Left is toward West, Right is toward East; Facing South: Left is toward East, Right is toward West.",
                "Relative Position Terminology: 'A is second to the left of B' means 1 person sits between A and B; 'A is adjacent to B' means A sits immediately next to B.",
                "Floor & Grid Puzzles: Ground floor is numbered 1; top floor is the highest number; use a grid matrix with definite clues first, followed by conditional negative eliminations."
            ],
            summary: "Comprehensive step-by-step techniques for solving complex seating arrangements, floor puzzles, scheduling grids, and multi-parameter elimination matrices.",
            content: `## 2. Analytical Puzzles & Seating Arrangement Techniques

Analytical puzzles test working memory, systematic deduction, and constraint satisfaction under multi-variable conditions.

### 2.1 Circular Seating Arrangements: Direction Rules
When $N$ individuals sit around a circular table:
- **Case 1: All Facing the Centre (Inward)**:
  - Moving to the **Right** corresponds to **Anti-Clockwise** direction.
  - Moving to the **Left** corresponds to **Clockwise** direction.
- **Case 2: All Facing Away from the Centre (Outward)**:
  - Moving to the **Right** corresponds to **Clockwise** direction.
  - Moving to the **Left** corresponds to **Anti-Clockwise** direction.
- **Case 3: Mixed Directions**:
  - Invert orientation mentally for outward-facing individuals.

| Number of People ($N$) | Person Directly Opposite | Position Formula |
|---|---|---|
| Even ($N = 6, 8, 10$) | Every person has an exact opposite seated person. | In an 8-person circle, person opposite position $P$ is $(P + 4) \\pmod 8$. |
| Odd ($N = 5, 7, 9$) | No person sits directly opposite to anyone. | Opposites do not exist. |

### 2.2 Linear Seating Arrangement Workflows
- **Facing North**:
  - Your Left hand is the arrangement's **Left**.
  - Your Right hand is the arrangement's **Right**.
- **Facing South**:
  - Your Left hand is the arrangement's **Right**.
  - Your Right hand is the arrangement's **Left**.
- **Parallel Rows Facing Each Other**:
  - Row 1 facing South; Row 2 facing North. The person at position $k$ in Row 1 faces person at position $k$ in Row 2.

### 2.3 Strategic Algorithm for Solving Multi-Variable Puzzles
1. **Step 1 (Construct Matrix Skeleton)**: Identify the fixed anchor variable (Days of the week: Monday to Sunday; Floors: 1 to 8; Months: Jan to Dec). Always fix the natural chronological or spatial sequence first!
2. **Step 2 (Plot Absolute Clues)**: Read through the problem and immediately write down definite, unambiguous statements (e.g., "P lives on Floor 5", "R was born in August").
3. **Step 3 (Tabulate Relative Blocks)**: For indirect clues, draw small shorthand blocks (e.g., $A = B + 2$, meaning one person sits between A and B; $C \\uparrow D$, meaning C sits immediately above D).
4. **Step 4 (Branch into Parallel Scenarios)**: If an ambiguous clue allows only 2 possibilities, draw Case 1 and Case 2 side-by-side. Never waste time guessing; let future clues naturally eliminate the contradictory branch.`
        },
        {
            id: "u9-topic-3",
            heading: "3. Coding-Decoding, Number/Letter Series & Alphanumeric Analogies",
            tag: "Coding & Series • High-Yield",
            readTime: "22 mins",
            keyTakeaways: [
                "Alphabet Positional Values: Learn forward positions ($A=1$ to $Z=26$) using the EJOTY mnemonic ($5, 10, 15, 20, 25$).",
                "Reverse Alphabet Pairs: The sum of forward and reverse positions of opposite letters is always 27 ($A+Z = 1+26 = 27$; $B+Y = 2+25 = 27$). Reverse pairs: AZ, BY, CX, DW, EV, FU, GT, HS, IR, JQ, KP, LO, MN.",
                "Number Series Types: Arithmetic differences (constant or AP differences), Geometric ratios, Prime number progressions, Alternating twin series, Square and Cube patterns ($n^2 \\pm k$, $n^3 \\pm k$).",
                "Coding Patterns: Direct letter shift ($+k$ or $-k$), Reverse order coding, Cross-transposition (in pairs or halves), Consonant/Vowel specific operations.",
                "Deciphering Message Codes: Identify common words across sentences and match with common code words through systematic intersection."
            ],
            summary: "Comprehensive formulas, memorization mnemonics, difference-tier analysis, and decoding heuristics for competitive exams.",
            content: `## 3. Coding-Decoding, Series Progressions & Analogy

Alphanumeric reasoning evaluates pattern identification, mathematical progression recognition, and symbolic encryption.

### 3.1 The English Alphabet Matrix & Positional Value Mnemonics
Memorizing forward and reverse numerical equivalents is mandatory for lightning-fast solving:

$$\\begin{array}{ccccccccccccc}
\\mathbf{A} & \\mathbf{B} & \\mathbf{C} & \\mathbf{D} & \\mathbf{E} & \\mathbf{F} & \\mathbf{G} & \\mathbf{H} & \\mathbf{I} & \\mathbf{J} & \\mathbf{K} & \\mathbf{L} & \\mathbf{M} \\\\
1 & 2 & 3 & 4 & 5 & 6 & 7 & 8 & 9 & 10 & 11 & 12 & 13 \\\\
\\hline
26 & 25 & 24 & 23 & 22 & 21 & 20 & 19 & 18 & 17 & 16 & 15 & 14 \\\\
\\mathbf{Z} & \\mathbf{Y} & \\mathbf{X} & \\mathbf{W} & \\mathbf{V} & \\mathbf{U} & \\mathbf{T} & \\mathbf{S} & \\mathbf{R} & \\mathbf{Q} & \\mathbf{P} & \\mathbf{O} & \\mathbf{N}
\\end{array}$$

- **Forward Reference: The EJOTY Rule**:
  $$E = 5, \\quad J = 10, \\quad O = 15, \\quad T = 20, \\quad Y = 25$$
- **Reverse Pair Rule (Sum = 27)**:
  $$\\text{Reverse Rank} = 27 - \\text{Forward Rank}$$
  *Popular Memory Mnemonics*: **A**-**Z** (Amazon), **B**-**Y** (Boy), **C**-**X** (Crux/Coca), **D**-**W** (Dew), **E**-**V** (Electric Vehicle), **F**-**U** (Fuel), **G**-**T** (GT Road), **H**-**S** (High School), **I**-**R** (Indian Railways), **J**-**Q** (Jungle Queen), **K**-**P** (Kurla-Patna), **L**-**O** (Love), **M**-**N** (Man).

### 3.2 Common Coding-Decoding Patterns
1. **Direct Positional Shift**: Each letter shifted forward or backward by a constant or incrementing value (e.g., $+1, +2, +3, \\dots$).
2. **Reverse Coding**: The word is written backward, and positions are then shifted.
3. **Cross / Diagonal Shift**: For a 6-letter word, divide into two halves of 3 letters each and cross-shift:
   $$\\text{First half: } (1 \\leftrightarrow 3, 2 \\text{ remains}); \\quad \\text{Second half: } (4 \\leftrightarrow 6, 5 \\text{ remains})$$
4. **Opposite Letter Coding**: Each letter is replaced by its 27-complement opposite letter (e.g., $K \\to P, I \\to R, N \\to M, G \\to T$).
5. **Vowel-Consonant Differential**: Vowels shifted by $+1$ while consonants shifted by $-1$, or vowels replaced by numbers ($A=1, E=2, I=3, O=4, U=5$).

### 3.3 Number Series: Pattern Recognition Techniques
- **Step-Difference (Tier) Method**: Calculate the first-order differences between consecutive terms:
  $$d_1 = a_2 - a_1, \\quad d_2 = a_3 - a_2, \\quad \\dots$$
  If $d_k$ is not constant, calculate the **second-order differences** ($d'_k = d_{k+1} - d_k$). Over $80\\%$ of competitive exam series resolve by the 2nd or 3rd difference tier!
- **Square and Cube Formulations**:
  - $n^2 + 1$: $2, 5, 10, 17, 26, 37, 50, \\dots$
  - $n^3 - 1$: $0, 7, 26, 63, 124, 215, 342, \\dots$
  - $n^3 + n$: $2, 10, 30, 68, 130, 222, 350, \\dots$
- **Alternating / Twin Series**: Two distinct series intertwined in odd and even positions.`
        },
        {
            id: "u9-topic-4",
            heading: "4. Direction Sense, Blood Relations & Order/Ranking Tests",
            tag: "Direction & Relations • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "Cardinal Directions: 4 Main Directions (North, South, East, West) and 4 Ordinal Directions (North-East, South-East, South-West, North-West) at 45° intervals.",
                "Pythagoras Theorem for Shortest Distance: $\\text{Displacement} = \\sqrt{(\\Delta x)^2 + (\\Delta y)^2}$.",
                "Shadows at Sunrise & Sunset: At sunrise, shadow falls towards the West; at sunset, shadow falls towards the East; at 12 noon, no horizontal shadow.",
                "Blood Relations Symbols: Male (+ or box), Female (- or circle), Married couple (= or double arrow), Siblings (- horizontal line), Generations (| vertical line).",
                "Order & Ranking Formulas: $\\text{Total} = \\text{Rank from Left} + \\text{Rank from Right} - 1$; $\\text{Rank from Right} = \\text{Total} - \\text{Rank from Left} + 1$."
            ],
            summary: "Comprehensive mathematical formulations for spatial displacement vectors, shadow kinematics, pedigree family-tree trees, and linear position ranking algorithms.",
            content: `## 4. Direction Vectors, Kinematics, Blood Pedigrees & Ranking Algorithms

Spatial reasoning and genealogical deduction test exact geometric vector calculation and kinship relationship mapping.

### 4.1 Direction Sense & Shortest Displacement
- **The Compass Framework**:
  - Clockwise sequence of main directions: **North ($0^\\circ$) $\\to$ East ($90^\\circ$) $\\to$ South ($180^\\circ$) $\\to$ West ($270^\\circ$)**.
  - A person walking North turns **Right $\\to$ East**, turns **Left $\\to$ West**.
  - A person walking South turns **Right $\\to$ West**, turns **Left $\\to$ East**.
- **Shortest Distance via Pythagoras Theorem**:
  If an individual walks $A$ metres North, then $B$ metres East, the straight-line shortest displacement from the starting point is:
  $$\\text{Distance} = \\sqrt{A^2 + B^2}$$
- **Solar Shadow Rules**:
  - **Sunrise**: The Sun is in the East. All shadows fall strictly towards the **West**.
    - If a person faces North at sunrise, their shadow falls to their **Left** (West).
    - If a person faces South at sunrise, their shadow falls to their **Right** (West).
  - **Sunset**: The Sun is in the West. All shadows fall strictly towards the **East**.
    - If a person faces North at sunset, their shadow falls to their **Right** (East).
    - If a person faces South at sunset, their shadow falls to their **Left** (East).

### 4.2 Blood Relations & Family Tree Notation
Draw family trees using standardized geometric notations to eliminate ambiguity:

| Symbol / Representation | Biological / Legal Relationship | Example Notation |
|---|---|---|
| **Square or $[+]$** | Male individual | $[A]$ represents a male. |
| **Circle or $[-]$** | Female individual | $(B)$ represents a female. |
| **Double Horizontal Line $[=]$** | Married Couple (Husband and Wife) | $[A] = (B)$ indicates husband and wife. |
| **Single Horizontal Line $[-]$** | Siblings (Brothers / Sisters) | $[A] - [C]$ indicates brothers. |
| **Vertical Drop Line $[|]$** | Generation Transition (Parent $\\to$ Child) | $[A]$ above, vertical drop to $[D]$ (Father and Son). |

- **Coded Blood Relations Tips**: In expressions like "$P \\times Q - R + S$", always parse from left to right, determining the gender of the individuals from the operator definitions.

### 4.3 Order & Ranking Mathematical Principles
Let $T$ be the total number of persons in a row:
1. **Finding Total from Dual Ranks of the Same Person**:
   $$T = \\text{Rank from Top (Left)} + \\text{Rank from Bottom (Right)} - 1$$
   *(We subtract 1 because the same person was counted twice).*
2. **Finding Unknown Rank from Known Total**:
   $$\\text{Rank from Bottom} = (T - \\text{Rank from Top}) + 1$$
3. **Interchange of Positions**:
   If Person A (initially $L_1$ from left) and Person B (initially $R_1$ from right) swap positions, and Person A becomes $L_2$ from left:
   $$T = L_2 + R_1 - 1$$
   $$\\text{New Rank of Person B from right} = R_1 + (L_2 - L_1)$$
4. **Persons Between Two Individuals (Non-overlapping vs. Overlapping)**:
   - **Non-Overlapping Case** (when $T > L + R$):
     $$\\text{Persons Between} = T - (L + R)$$
   - **Overlapping Case** (when $T < L + R$):
     $$\\text{Persons Between} = (L + R) - T - 2$$`
        },
        {
            id: "u9-topic-5",
            heading: "5. Non-Verbal Reasoning & Figure Counting (Triangles, Squares, Matrices)",
            tag: "Non-Verbal & Spatial • Core",
            readTime: "20 mins",
            keyTakeaways: [
                "Counting Triangles in a Divided Triangle: For a triangle divided into $n$ vertical segments, $\\text{Total Triangles} = \\frac{n(n+1)}{2}$.",
                "Counting Triangles in a Quadrilateral: If a square/rectangle is divided by diagonals into $n$ parts, $\\text{Total Triangles} = 2n$.",
                "Counting Squares in a Grid ($m \\times n$): For an $n \\times n$ square grid, $\\text{Total Squares} = \\sum_{i=1}^n i^2 = \\frac{n(n+1)(2n+1)}{6}$.",
                "Counting Rectangles in a Grid: For an $m \\times n$ grid, $\\text{Total Rectangles} = \\left(\\frac{m(m+1)}{2}\\right) \\times \\left(\\frac{n(n+1)}{2}\\right)$.",
                "Mirror vs Water Images: In a Mirror Image (vertical mirror), Left and Right invert while Top and Bottom remain unchanged; in a Water Image (horizontal mirror), Top and Bottom invert while Left and Right remain unchanged."
            ],
            summary: "Comprehensive analytical formulas and geometric heuristics for non-verbal series, figure decomposition, pattern completion, and mirror/water reflection logic.",
            content: `## 5. Non-Verbal Reasoning & Spatial Figure Geometry

Non-verbal reasoning tests visual-spatial aptitude, pattern manipulation, symmetry identification, and geometric enumeration.

### 5.1 Geometric Figure Counting Formulas
Memorize these standardized mathematical counting shortcuts for competitive exams:

#### 1. Counting Triangles
- **Vertical Partition of a Vertex**: A main triangle with $n$ smaller base subdivisions:
  $$\\text{Total Triangles} = 1 + 2 + 3 + \\dots + n = \\frac{n(n+1)}{2}$$
  *Example*: If base is divided into 4 segments, $\\text{Triangles} = \\frac{4 \\times 5}{2} = 10$.
  If there are $H$ horizontal lines cutting across, multiply by $H$:
  $$\\text{Total Triangles} = \\frac{n(n+1)}{2} \\times H$$
- **Square / Rectangle Divided by Diagonals**: A quadrilateral with diagonals intersecting, dividing it into $n$ small triangular segments:
  $$\\text{Total Triangles} = 2 \\times n$$
  *Example*: A square with both diagonals drawn has $n = 4$ triangles $\\implies 2 \\times 4 = 8$ triangles. If subdivided further into 8 sectors, $\\text{Total} = 2 \\times 8 = 16$ triangles.
- **Embedded Triangles**: A smaller triangle inscribed inside a larger triangle by connecting midpoints creates 4 new internal triangles:
  $$\\text{Total Triangles} = 4k + 1$$
  where $k$ is the number of internal inscribed triangles.

#### 2. Counting Squares and Rectangles
- **Squares in an $n \\times n$ Symmetric Grid**:
  $$\\text{Total Squares} = 1^2 + 2^2 + 3^2 + \\dots + n^2 = \\frac{n(n+1)(2n+1)}{6}$$
  *Example*: In a $4 \\times 4$ chessboard grid:
  $$\\text{Squares} = 1^2 + 2^2 + 3^2 + 4^2 = 1 + 4 + 9 + 16 = 30\\text{ squares}$$
- **Squares in an $m \\times n$ Asymmetric Grid ($m \\ne n$)**:
  Multiply dimensions successively down to 1:
  $$\\text{Squares} = (m \\times n) + ((m-1) \\times (n-1)) + ((m-2) \\times (n-2)) + \\dots$$
- **Rectangles in an $m \\times n$ Grid (including squares)**:
  $$\\text{Total Rectangles} = \\left( \\frac{m(m+1)}{2} \\right) \\times \\left( \\frac{n(n+1)}{2} \\right)$$

### 5.2 Principles of Mirror and Water Images
| Image Transformation | Orientation of Mirror | Inversion Rule | Elements Unchanged |
|---|---|---|---|
| **Mirror Image** | Vertical Plane ($M_1 - M_2$ at side) | **Left and Right are completely inverted** ($L \\leftrightarrow R$). | **Top and Bottom remain strictly unchanged.** |
| **Water Image** | Horizontal Plane ($M_1 - M_2$ at base) | **Top and Bottom are completely inverted** ($T \\leftrightarrow B$). | **Left and Right remain strictly unchanged.** |

- **Symmetrical Capital Letters**:
  - Same in Mirror Image (11 letters): **A, H, I, M, O, T, U, V, W, X, Y**.
  - Same in Water Image (9 letters): **B, C, D, E, H, I, K, O, X**.
  - Same in Both Mirror and Water: **H, I, O, X**.`
        }
    ]
};

async function run() {
    await saveUnitContent(2116, comprehensiveUnit9, "Comprehensive textbook-quality study eNotes covering Syllogisms, Venn Diagrams, Seating Arrangements, Coding-Decoding, Number Series, Direction Sense, Blood Relations, and Non-Verbal Figure Counting.");
}

run()
    .then(() => {
        console.log("Unit 9 expansion complete!");
        process.exit(0);
    })
    .catch(err => {
        console.error("Error expanding Unit 9:", err);
        process.exit(1);
    });
