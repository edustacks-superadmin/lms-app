const { saveUnitContent, prisma } = require('./save_unit_helper');

const comprehensiveUnit10 = {
    title: "Unit 10: Data Analysis & Basic Statistics — Comprehensive eNotes",
    subject: "APPSC General Studies & Mental Ability",
    version: "2026.2 (Comprehensive Edition)",
    headings: [
        {
            id: "u10-topic-1",
            heading: "1. Measures of Central Tendency & Dispersion (Mean, Median, Mode, SD, CV)",
            tag: "Basic Statistics • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "Measures of Central Tendency: Arithmetic Mean (AM), Median (positional average, unaffected by extreme outliers), Mode (most frequent observation).",
                "Karl Pearson's Empirical Relationship for Moderately Skewed Distributions: $\\text{Mode} = 3\\text{Median} - 2\\text{Mean}$.",
                "Geometric Mean (GM) & Harmonic Mean (HM): For positive values, $\\text{AM} \\ge \\text{GM} \\ge \\text{HM}$; for two values $a$ and $b$, $\\text{GM}^2 = \\text{AM} \\times \\text{HM}$.",
                "Measures of Dispersion: Range ($L - S$), Mean Deviation, Variance ($\\sigma^2$), Standard Deviation ($\\sigma = \\sqrt{\\text{Variance}}$).",
                "Coefficient of Variation (CV): $\\text{CV} = \\left(\\frac{\\sigma}{\\bar{x}}\\right) \\times 100$; the distribution with the smaller CV is more consistent, stable, and uniform."
            ],
            summary: "Comprehensive mathematical formulations, step-by-step algorithms, empirical formulas, and properties of statistical averages and dispersion metrics.",
            content: `## 1. Measures of Central Tendency and Statistical Dispersion

Descriptive statistics condenses large volumes of raw observational data into singular representative parameters describing central clustering and variability.

### 1.1 Measures of Central Tendency: Formulas and Properties
- **1. Arithmetic Mean ($\\bar{x}$)**:
  - For Individual Series:
    $$\\bar{x} = \\frac{\\sum x_i}{N}$$
  - For Grouped Frequency Distribution:
    $$\\bar{x} = \\frac{\\sum f_i x_i}{\\sum f_i}$$
  - *Mathematical Property*: The algebraic sum of deviations of all observations from their arithmetic mean is **always zero**:
    $$\\sum (x_i - \\bar{x}) = 0$$
- **2. Median ($M$)**:
  - The value of the middle-most observation when the dataset is arranged in ascending order of magnitude.
  - For Odd $N$: $\\text{Median} = \\left( \\frac{N+1}{2} \\right)^{\\text{th}}\\text{ term}$.
  - For Even $N$: $\\text{Median} = \\frac{1}{2} \\left[ \\left(\\frac{N}{2}\\right)^{\\text{th}} + \\left(\\frac{N}{2} + 1\\right)^{\\text{th}} \\right]$.
  - For Continuous Grouped Series:
    $$M = L + \\left( \\frac{\\frac{N}{2} - CF}{f} \\right) \\times h$$
    where $L$ is lower limit of median class, $CF$ is cumulative frequency of preceding class, $f$ is frequency, $h$ is class width.
- **3. Mode ($Z$)**:
  - The observation with the highest frequency.
  - Continuous Series Formula:
    $$Z = L + \\left( \\frac{f_1 - f_0}{2f_1 - f_0 - f_2} \\right) \\times h$$
    where $f_1$ is modal class frequency, $f_0$ is preceding frequency, $f_2$ is succeeding frequency.
- **Empirical Relationship**: In a moderately skewed unimodal frequency distribution:
  $$\\mathbf{\\text{Mode} = 3\\text{Median} - 2\\text{Mean}}$$

### 1.2 Comparison of Mathematical vs. Positional Averages
| Measure | Nature & Definition | Sensitivity to Extreme Outliers | Best Analytical Application |
|---|---|---|---|
| **Arithmetic Mean** | Mathematical average based on every value. | **Highly Sensitive** (distorted by extreme high/low values). | Normal distributions, symmetric continuous variables. |
| **Median** | Positional average dividing distribution in half. | **Completely Insensitive** (resistant to outliers). | Skewed data: Income distribution, salaries, wealth. |
| **Mode** | Positional value corresponding to peak frequency. | **Insensitive** to extreme outlier magnitudes. | Qualitative/categorical data: Popular shoe sizes, top sales. |
| **Geometric Mean (GM)** | $\\text{GM} = \\sqrt[n]{x_1 x_2 \\dots x_n}$ | Less sensitive than AM. | Percentages, growth rates, index numbers, compound ratios. |
| **Harmonic Mean (HM)** | Reciprocal of the arithmetic mean of reciprocals. | Gives greater weight to smaller observations. | Average speeds, rates, prices per unit cost. |

### 1.3 Measures of Statistical Dispersion
- **Range**:
  $$\\text{Range} = \\text{Maximum Value } (L) - \\text{Minimum Value } (S)$$
- **Standard Deviation ($\\sigma$)**:
  The positive square root of the arithmetic mean of squared deviations taken from the arithmetic mean:
  $$\\sigma = \\sqrt{\\frac{\\sum (x_i - \\bar{x})^2}{N}}$$
  $$\\text{Variance} = \\sigma^2$$
- **Coefficient of Variation (CV)**:
  A dimensionless, unit-free relative measure of dispersion introduced by Karl Pearson:
  $$\\mathbf{\\text{CV} = \\left( \\frac{\\sigma}{\\bar{x}} \\right) \\times 100\\%}$$
  - **Rule of Consistency**: When comparing two series:
    - The series with the **lower CV** is **more consistent, more stable, and more uniform**.
    - The series with the **higher CV** exhibits **greater variability and inconsistency**.`
        },
        {
            id: "u10-topic-2",
            heading: "2. Tabular Data Interpretation & Complex Statistical Tables",
            tag: "Data Interpretation • High-Yield",
            readTime: "22 mins",
            keyTakeaways: [
                "Tabulation Components: Table Number, Title, Stub (row headings on the left), Caption (column headings at the top), Body (numerical data cells), Headnote, and Footnote.",
                "Percentage Calculation Formulas: $A$ is what % of $B$: $\\left(\\frac{A}{B}\\right) \\times 100$; Percentage increase/decrease: $\\left(\\frac{\\text{Final} - \\text{Initial}}{\\text{Initial}}\\right) \\times 100$.",
                "Average Annual Growth Rate: $\\text{AAGR} = \\frac{\\text{Total Growth over } n \\text{ periods}}{n}$.",
                "Compound Annual Growth Rate (CAGR): $\\text{CAGR} = \\left( \\frac{\\text{Final Value}}{\\text{Initial Value}} \\right)^{\\frac{1}{n}} - 1$.",
                "Missing Table Data Deduction: Apply row sums, column totals, and known mathematical ratios to systematically solve unknown algebraic variables ($x, y$)."
            ],
            summary: "Comprehensive breakdown of statistical table architectures, rapid percentage calculation shortcuts, missing data deduction, and ratio interpretation.",
            content: `## 2. Tabulation and Statistical Data Table Interpretation

Data tables represent the most structured, dense method of presenting multidimensional quantitative information. Solving tabular DI questions requires rapid mental estimation and precise percentage algebra.

### 2.1 Essential Components of a Statistical Table
1. **Table Number & Title**: Clear description of the dataset, geographical coverage, and time period.
2. **Stub**: The extreme left-hand column containing **row designations / descriptions**.
3. **Caption**: The uppermost horizontal heading containing **column designations and units of measurement**.
4. **Body**: The primary numerical grid containing the actual observed values.
5. **Footnote & Source**: Clarifies abbreviations, survey methodologies, and data sources.

### 2.2 Core Quantitative Formulas for Data Interpretation
- **1. Basic Percentage Ratio**:
  $$\\text{"}A\\text{ is what percent of }B\\text{"} \\implies \\left( \\frac{A}{B} \\right) \\times 100$$
- **2. Percentage Comparison (More / Less Than)**:
  $$\\text{"}A\\text{ is what percent more than }B\\text{"} \\implies \\left( \\frac{A - B}{B} \\right) \\times 100$$
  $$\\text{"}B\\text{ is what percent less than }A\\text{"} \\implies \\left( \\frac{A - B}{A} \\right) \\times 100$$
  *Golden Exam Rule*: The entity following the word **"than"** or **"of"** is **always placed in the denominator!**
- **3. Ratio Conversion Shortcut Matrix**:
  $$\\begin{array}{lcllcl}
  1/2 = 50\\% &\\quad& 1/3 = 33.33\\% &\\quad& 1/4 = 25\\% &\\quad& 1/5 = 20\\% \\\\
  1/6 = 16.67\\% &\\quad& 1/7 = 14.28\\% &\\quad& 1/8 = 12.5\\% &\\quad& 1/9 = 11.11\\% \\\\
  1/10 = 10\\% &\\quad& 1/11 = 9.09\\% &\\quad& 1/12 = 8.33\\% &\\quad& 1/16 = 6.25\\%
  \\end{array}$$

### 2.3 Worked Example: Multi-Column Production & Revenue Table
Consider the following agricultural production data for 4 consecutive financial years:

| Year | Foodgrains (Lakh MT) | Oilseeds (Lakh MT) | Total Revenue (₹ Crore) | Average Price (₹/MT) |
|---|---|---|---|---|
| **2021-22** | $120$ | $40$ | $32,000$ | $2,000$ |
| **2022-23** | $150$ | $50$ | $44,000$ | $2,200$ |
| **2023-24** | $180$ | $60$ | $60,000$ | $2,500$ |
| **2024-25** | $210$ | $70$ | $78,400$ | $2,800$ |

- **Question**: What is the percentage increase in total production (Foodgrains + Oilseeds) from 2021-22 to 2024-25?
- **Step 1**: Total in 2021-22 = $120 + 40 = 160\\text{ Lakh MT}$.
- **Step 2**: Total in 2024-25 = $210 + 70 = 280\\text{ Lakh MT}$.
- **Step 3**: Absolute increase = $280 - 160 = 120\\text{ Lakh MT}$.
- **Step 4**: Percentage increase = $\\left( \\frac{120}{160} \\right) \\times 100 = \\frac{3}{4} \\times 100 = \\mathbf{75\\%}$.`
        },
        {
            id: "u10-topic-3",
            heading: "3. Bar Charts, Histograms & Frequency Distributions",
            tag: "Bar Charts & Histograms • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "Bar Chart Types: Simple Bar Chart (one variable across categories), Multiple / Grouped Bar Chart (two or more related variables side-by-side), Sub-divided / Stacked Bar Chart (total partitioned into components), Percentage Stacked Bar Chart.",
                "Bar Chart vs Histogram: Bar charts have uniform gaps between bars and represent categorical or discrete data; Histograms have no gaps (continuous rectangles) and represent continuous class intervals where area represents frequency.",
                "Histogram Area Property: In a histogram with unequal class widths, heights of rectangles must be adjusted using Frequency Density: $\\text{Frequency Density} = \\frac{\\text{Class Frequency}}{\\text{Class Width}}$.",
                "Frequency Polygon & Curve: Formed by joining the midpoints of the tops of adjacent histogram rectangles with straight line segments.",
                "Exam Strategy for Bar Charts: Use horizontal ruler alignment or grid increments; identify whether scale is linear or logarithmic."
            ],
            summary: "Comprehensive guide to geometric data visualization, bar graph taxonomy, histogram area densities, and continuous frequency curve analysis.",
            content: `## 3. Bar Charts, Histograms and Continuous Frequency Graphs

Bar charts and histograms provide two-dimensional rectangular graphical representations of discrete and continuous quantitative distributions.

### 3.1 Taxonomy of Bar Charts
1. **Simple Bar Chart**:
   - Represents a single quantitative parameter over distinct temporal or categorical groups (e.g., Annual Rice Production from 2020 to 2025).
   - The height (or length) of the bar is directly proportional to the magnitude of the observation; width of the bar is arbitrary and uniform.
2. **Multiple / Grouped Bar Chart**:
   - Displays two or more interrelated attributes simultaneously side-by-side for each category (e.g., Import vs. Export values for 5 nations).
   - Enables immediate inter-group and intra-group visual comparisons.
3. **Sub-divided / Component / Stacked Bar Chart**:
   - The total bar height represents the aggregate quantity, subdivided internally into constituent segments (e.g., Total college enrollment split into Arts, Science, and Commerce).
4. **Percentage Sub-divided Bar Chart**:
   - All bars are drawn to an identical uniform height of $100\\%$, with individual segments representing percentage contributions.

### 3.2 Histograms vs. Bar Charts: Fundamental Scientific Distinctions
| Parameter of Distinction | Bar Chart | Histogram |
|---|---|---|
| **Data Nature** | Categorical, qualitative, or **discrete quantitative** data. | **Continuous quantitative** frequency distributions (e.g., age groups, income intervals). |
| **Spacing between Columns** | **Uniform spaces/gaps** exist between successive bars (reflecting discrete separation). | **No spaces/gaps** between adjacent rectangles (continuous boundaries: $0-10, 10-20$). |
| **Significance of Column Area** | Only the **height** matters; width is arbitrary. | The **Area of each rectangle** is directly proportional to its class frequency. |
| **Unequal Class Intervals** | Cannot naturally accommodate unequal classes. | Handled by adjusting height to **Frequency Density**: $\\frac{\\text{Frequency}}{\\text{Class Width}}$. |
| **Statistical Mode Derivation** | Cannot locate exact continuous mode. | The highest rectangle directly yields the **Mode** through diagonal corner intersection. |

### 3.3 Frequency Polygon and Ogives
- **Frequency Polygon**:
  - Constructed by connecting the mid-points (class marks, $x_i = \\frac{L_1 + L_2}{2}$) of the upper horizontal edges of all histogram rectangles with straight lines.
  - The polygon is closed at both ends by extending lines to the mid-points of hypothetical adjacent zero-frequency classes on the horizontal axis.
- **Ogives (Cumulative Frequency Curves)**:
  - **"Less than" Ogive**: Ascending S-shaped curve plotting cumulative frequencies against the **upper class limits**.
  - **"More than" Ogive**: Descending S-shaped curve plotting cumulative frequencies against the **lower class limits**.
  - **The Median Intersection Property**: The point of intersection of the "Less than" and "More than" ogives, when projected vertically down onto the horizontal $X$-axis, gives the **exact value of the Median ($M$)**!`
        },
        {
            id: "u10-topic-4",
            heading: "4. Pie Charts & Angular Sectoral Data Analysis",
            tag: "Pie Charts • High-Yield",
            readTime: "22 mins",
            keyTakeaways: [
                "Total Angle in a Circle: A complete circle subtends $360^\\circ$ at the centre, corresponding to 100% of the total dataset.",
                "Universal Conversion Formula: $\\text{Central Angle } (\\theta) = \\left( \\frac{\\text{Component Value}}{\\text{Total Value}} \\right) \\times 360^\\circ$.",
                "Percentage-to-Degree Equivalence: $100\\% = 360^\\circ \\implies 1\\% = 3.6^\\circ$; $10\\% = 36^\\circ$; $25\\% = 90^\\circ$ (right angle); $50\\% = 180^\\circ$ (straight line).",
                "Degree-to-Percentage Equivalence: $\\text{Percentage} = \\left( \\frac{\\theta}{360^\\circ} \\right) \\times 100\\% = \\frac{\\theta}{3.6}$.",
                "Multi-Pie Comparisons: Never compare absolute values across two different pie charts directly using angles alone unless the total base values of both pie charts are proven identical!"
            ],
            summary: "Comprehensive mathematical guide to angular sectoral conversions, degree-percentage lookup tables, multi-circle comparative ratios, and rapid exam shortcuts.",
            content: `## 4. Pie Charts (Circle Graphs) and Angular Sector Analysis

A pie chart is a circular statistical diagram divided into sectors, where the arc length and central angle of each sector are proportional to the numerical quantity it represents.

### 4.1 The Fundamental Angular Geometry of Pie Charts
- Total central angle subtended at the centre of the circle = **$360^\\circ$**.
- Total aggregate percentage of all components = **$100\\%$**.
- **Equivalence Conversion**:
  $$100\\% \\equiv 360^\\circ \\implies 1\\% = \\frac{360^\\circ}{100} = \\mathbf{3.6^\\circ}$$
  $$1^\\circ = \\frac{100\\%}{360} = \\left( \\frac{5}{18} \\right)\\% \\approx \\mathbf{0.277\\%}$$

#### Central Angle and Percentage Equivalences Table
| Percentage ($P\\%$) | Central Angle ($\\theta$) | Common Fractional Value |
|---|---|---|
| **$5\\%$** | $5 \\times 3.6^\\circ = \\mathbf{18^\\circ}$ | $1/20$ |
| **$10\\%$** | $10 \\times 3.6^\\circ = \\mathbf{36^\\circ}$ | $1/10$ |
| **$12.5\\%$** | $12.5 \\times 3.6^\\circ = \\mathbf{45^\\circ}$ | $1/8$ |
| **$15\\%$** | $15 \\times 3.6^\\circ = \\mathbf{54^\\circ}$ | $3/20$ |
| **$20\\%$** | $20 \\times 3.6^\\circ = \\mathbf{72^\\circ}$ | $1/5$ |
| **$25\\%$** | $25 \\times 3.6^\\circ = \\mathbf{90^\\circ}$ (Quarter circle) | $1/4$ |
| **$30\\%$** | $30 \\times 3.6^\\circ = \\mathbf{108^\\circ}$ | $3/10$ |
| **$33.33\\%$** | $33.33 \\times 3.6^\\circ = \\mathbf{120^\\circ}$ (One-third circle) | $1/3$ |
| **$50\\%$** | $50 \\times 3.6^\\circ = \\mathbf{180^\\circ}$ (Semicircle) | $1/2$ |

### 4.2 Step-by-Step Calculation Protocols
- **Converting Component Value to Central Angle**:
  $$\\theta_i = \\left( \\frac{\\text{Value}_i}{\\text{Total Value}} \\right) \\times 360^\\circ$$
- **Finding Absolute Value from Known Sector Angle**:
  $$\\text{Value}_i = \\left( \\frac{\\theta_i}{360^\\circ} \\right) \\times \\text{Total Value}$$
- **Ratio of Two Sectors**:
  $$\\frac{\\text{Value}_A}{\\text{Value}_B} = \\frac{\\theta_A}{\\theta_B}$$
  *Notice that the Total Value cancels out!* When asked for the ratio of two sectors in the same pie chart, you **never need to calculate the actual values**; simply compute the ratio of their central angles!

### 4.3 Worked Example: Family Budget Sector Analysis
A household has a total monthly income of **₹60,000**. The expenditure breakdown is given as:
- Food: $108^\\circ$
- Rent: $72^\\circ$
- Education: $54^\\circ$
- Savings: $54^\\circ$
- Miscellaneous: $72^\\circ$

1. **Calculate Food Expenditure**:
   $$\\text{Food} = \\left( \\frac{108^\\circ}{360^\\circ} \\right) \\times 60,000 = \\frac{3}{10} \\times 60,000 = \\mathbf{₹18,000}$$
2. **Calculate Percentage spent on Education**:
   $$\\text{Percentage} = \\frac{54^\\circ}{3.6} = \\mathbf{15\\%}$$
3. **What is the ratio of expenditure on Rent to Savings?**:
   $$\\frac{\\text{Rent}}{\\text{Savings}} = \\frac{72^\\circ}{54^\\circ} = \\frac{4}{3} = \\mathbf{4:3}$$`
        },
        {
            id: "u10-topic-5",
            heading: "5. Line Graphs, Time-Series Analysis & Data Sufficiency Rules",
            tag: "Time-Series & Sufficiency • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "Line Graphs: Best suited for time-series continuous tracking (GDP growth, share prices, inflation trends); slope of line segment indicates rate of change (steep positive slope = rapid growth).",
                "Four Components of Time Series: Secular Trend ($T$), Seasonal Variations ($S$), Cyclical Fluctuations ($C$), Irregular / Random Noise ($I$).",
                "Data Sufficiency (DS) Structure: Problem statement followed by Statement (1) and Statement (2); goal is to determine whether statements provide sufficient data to find a unique definite answer, NOT to calculate the final number.",
                "5 Standard DS Answer Choices: A (Statement 1 alone is sufficient), B (Statement 2 alone is sufficient), C (Both together are sufficient), D (Each statement alone is sufficient), E (Neither statement is sufficient).",
                "Systematic DS 12-Step Elimination Protocol: Test (1) alone $\\implies$ if Yes, eliminate B, C, E; test (2) alone $\\implies$ if Yes, choice is D; if No, choice is A. If (1) alone was No, eliminate A, D; test (2) alone $\\dots$"
            ],
            summary: "Comprehensive guide to time-series trend slope analytics, cumulative curves, and the systematic decision-tree logic for Data Sufficiency questions.",
            content: `## 5. Line Graphs, Time-Series Trends & Data Sufficiency Logic

Time-series line graphs visualize temporal trajectory and rate of change, while Data Sufficiency tests rigorous mathematical reasoning and constraint completeness.

### 5.1 Line Graphs: Slope & Trend Dynamics
A line graph connects discrete numerical observations sampled over sequential time intervals ($t_1, t_2, \\dots, t_n$) with continuous straight-line segments.
- **Slope as Marginal Rate of Change**:
  $$\\text{Slope } (m) = \\frac{\\Delta y}{\\Delta x} = \\frac{y_2 - y_1}{x_2 - x_1}$$
  - **Positive Slope ($m > 0$)**: Growth / expansion over the period.
  - **Negative Slope ($m < 0$)**: Contraction / decline over the period.
  - **Zero Slope ($m = 0$)**: Stagnation / unchanged value.
  - The **steepest line segment** indicates the **maximum rate of growth or decline**!
- **Multiple Line Graphs**: Enables immediate comparison between two competing entities (e.g., Company A vs. Company B sales over 12 months), with points of line intersection indicating identical values.

### 5.2 Classical Time-Series Decomposition Models
Economic time series are analytically decomposed into four distinct additive or multiplicative components:
$$Y = T + S + C + I \\quad \\text{or} \\quad Y = T \\times S \\times C \\times I$$
1. **Secular Trend ($T$)**: The long-term, smooth underlying movement over decades (e.g., secular increase in Indian literacy rates).
2. **Seasonal Variation ($S$)**: Periodic, regular fluctuations occurring within a single year due to climatic seasons or social festivals (e.g., spike in consumer electronics purchases during Diwali).
3. **Cyclical Variation ($C$)**: Recurrent, wave-like oscillations lasting between 2 to 10 years caused by economic business cycles (Expansion, Peak, Contraction, Trough).
4. **Irregular / Random Movement ($I$)**: Unpredictable, erratic shocks caused by natural disasters, wars, or pandemics.

### 5.3 Data Sufficiency: The 5-Step Systematic Elimination Tree
Data Sufficiency questions consist of a question followed by two numbered statements: (1) and (2).

#### The Standard 5-Choice Framework
- **Option A**: Statement (1) **ALONE is sufficient**, but Statement (2) alone is NOT sufficient.
- **Option B**: Statement (2) **ALONE is sufficient**, but Statement (1) alone is NOT sufficient.
- **Option C**: **BOTH statements TOGETHER are sufficient**, but NEITHER statement alone is sufficient.
- **Option D**: **EACH statement ALONE is sufficient** (either 1 alone or 2 alone gives the unique answer).
- **Option E**: Statements (1) and (2) TOGETHER are **NOT sufficient** (additional data is needed).

#### The Decision-Tree Algorithm
1. **Step 1: Test Statement (1) Alone**:
   - Forget that Statement (2) exists! Does Statement (1) provide a single, unique, definite answer?
   - **If YES**: Options B, C, and E are permanently eliminated. The answer MUST be either **A or D**.
     - Now test Statement (2) alone: If (2) also works $\\implies$ **Choice D**. If (2) fails $\\implies$ **Choice A**.
   - **If NO**: Options A and D are permanently eliminated. The answer MUST be **B, C, or E**.
     - Now test Statement (2) alone: If (2) alone works $\\implies$ **Choice B**.
     - If (2) alone fails $\\implies$ Combine both (1) and (2). If combined they work $\\implies$ **Choice C**. If combined they still fail $\\implies$ **Choice E**.`
        }
    ]
};

async function run() {
    await saveUnitContent(2117, comprehensiveUnit10, "Comprehensive textbook-quality study eNotes covering Central Tendency (Mean, Median, Mode), Standard Deviation, Data Tables, Bar Charts, Histograms, Pie Charts, and Data Sufficiency.");
}

run()
    .then(() => {
        console.log("Unit 10 expansion complete!");
        process.exit(0);
    })
    .catch(err => {
        console.error("Error expanding Unit 10:", err);
        process.exit(1);
    });
