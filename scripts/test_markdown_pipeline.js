import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Import compiled or dynamically evaluate markdownPipeline
const pipelineModulePath = path.resolve(__dirname, '../src/utils/markdownPipeline.ts');
const pipelineContent = fs.readFileSync(pipelineModulePath, 'utf8');

// Use ts-node or simple transpile using dynamic evaluation or esbuild / node
import { preprocessMarkdown, escapeCurrencyDollars, normalizeMathDelimiters, normalizeBoldSpacing } from '../src/utils/markdownPipeline.ts';

console.log("=== Markdown Pipeline Unit Tests ===\n");
let passed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`✅ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`❌ FAIL: ${name}`);
    console.error(err);
    process.exit(1);
  }
}

// TC-1: Matrix and multiline block math
test("TC-1: Matrix block math with multiline delimiters", () => {
  const input = `\\[
D_2=\\begin{vmatrix}
a_{11}&a_{12}\\\\
a_{21}&a_{22}
\\end{vmatrix}>0
\\]`;
  const out = preprocessMarkdown(input);
  assert(out.includes("$$\nD_2=\\begin{vmatrix}"));
  assert(out.includes("\\end{vmatrix}>0\n$$"));
});

// TC-2: Currency formatting
test("TC-2: Currency amounts with digits are escaped to \\$", () => {
  const input = `价格从 $50 涨到 $100，特价 $5.99，范围 $10-$20。`;
  const out = preprocessMarkdown(input);
  assert(out.includes("\\$50"));
  assert(out.includes("\\$100"));
  assert(out.includes("\\$5.99"));
  assert(out.includes("\\$10-\\$20"));
});

// TC-3: Standard inline math
test("TC-3: Standard inline math is converted or preserved", () => {
  const input = `已知 \\( x = \\frac{1}{2} \\)，求 \\( y \\)，且 $z = 3$ 与 $0$`;
  const out = preprocessMarkdown(input);
  assert(out.includes("$x = \\frac{1}{2}$"));
  assert(out.includes("$y$"));
  assert(out.includes("$z = 3$"));
  assert(out.includes("$0$"));
});

// TC-4: Standalone LaTeX environment
test("TC-4: Standalone LaTeX environment without brackets is wrapped", () => {
  const input = `
\\begin{bmatrix}
1 & 0 \\\\
0 & 1
\\end{bmatrix}
`;
  const out = preprocessMarkdown(input);
  assert(out.includes("$$\n\\begin{bmatrix}"));
  assert(out.includes("\\end{bmatrix}\n$$"));
});

// TC-5: Code block protection
test("TC-5: Code blocks containing LaTeX or dollar signs remain unchanged", () => {
  const input = `\`\`\`bash
echo "$HOME"
price=\\$100
\\[not_math\\]
\`\`\``;
  const out = preprocessMarkdown(input);
  assert.strictEqual(out, input);
});

// TC-6: Inline code protection
test("TC-6: Inline code containing dollar and brackets remains unchanged", () => {
  const input = `使用命令 \`npm i -g $PACKAGE\` 和 \`arr[0]\``;
  const out = preprocessMarkdown(input);
  assert.strictEqual(out, input);
});

// TC-7: CJK punctuation bold
test("TC-7: CJK punctuation bold is preserved", () => {
  const input = `**注意：**请保留**（重要）**选项`;
  const out = preprocessMarkdown(input);
  assert.strictEqual(out, input);
});

// TC-8: Bold with internal whitespace
test("TC-8: Bold with internal whitespace is trimmed", () => {
  const input = `这是 ** 加粗文本 ** 和 **normal**`;
  const out = preprocessMarkdown(input);
  assert(out.includes("**加粗文本**"));
  assert(out.includes("**normal**"));
});

// TC-9: Mixed complex document
test("TC-9: Mixed complex document does not collapse", () => {
  const input = `# 总结
这里有 $50 现金，公式是 \\[ E=mc^2 \\]，代码是 \`code $1\`。
\\begin{aligned}
a &= b + c
\\end{aligned}
** 加粗 ** 文本。`;
  const out = preprocessMarkdown(input);
  assert(out.includes("\\$50"));
  assert(out.includes("$$\nE=mc^2\n$$"));
  assert(out.includes("`code $1`"));
  assert(out.includes("$$\n\\begin{aligned}"));
  assert(out.includes("**加粗**"));
});

// TC-10: Multiline LaTeX environment (cases) inside \[ ... \] is intact and not split
test("TC-10: Multiline LaTeX cases inside \\[ ... \\] is not split", () => {
  const input = `均匀分布 \\(U[0,1]\\) 的概率密度函数为  
\\[
f(t)=
\\begin{cases}
1, & 0\\le t\\le 1,\\\\
0, & \\text{其他}.
\\end{cases}
\\]`;
  const out = preprocessMarkdown(input);
  assert(out.includes("$U[0,1]$"));
  // Ensure the whole formula is inside a single $$ ... $$ block
  assert(out.includes("$$\nf(t)=\n\\begin{cases}"));
  assert(out.includes("\\end{cases}\n$$"));
  // Must NOT contain unrendered cases or split $$
  assert(!out.includes("f(t)=\n$$\n\n\\begin{cases}"));
});

// TC-11: Multiline LaTeX environment (aligned) inside $$ ... $$ is not split
test("TC-11: Multiline LaTeX aligned inside $$ ... $$ is not split", () => {
  const input = `$$
\\begin{aligned}
x &= 1 \\\\
y &= 2
\\end{aligned}
$$`;
  const out = preprocessMarkdown(input);
  assert(out.includes("$$\n\\begin{aligned}"));
  assert(out.includes("\\end{aligned}\n$$"));
  assert(!out.includes("$$\n\n$$\n\\begin{aligned}"));
});

// TC-12: \[ ... \] inside a list item must not turn following text into an indented code block
test("TC-12: \\[ ... \\] inside a list item keeps following text out of a code block", () => {
  const input = `2.  前面的系数 \\(A e^{\\frac{1}{4}}\\) 对应 \\(\\frac{1}{\\sqrt{2\\pi}\\sigma}\\)。
    已知 \\(\\sigma = \\frac{1}{\\sqrt{2}}\\)，代入右边：
    \\[
\\frac{1}{\\sqrt{2\\pi} \\cdot \\frac{1}{\\sqrt{2}}} = \\frac{1}{\\sqrt{\\pi}}
\\]
    所以：\\(A e^{\\frac{1}{4}} = \\frac{1}{\\sqrt{\\pi}}\\)。
    解得：**\\(A = \\frac{1}{\\sqrt{\\pi}} e^{-\\frac{1}{4}}\\)**。（第一空搞定！）`;
  const out = preprocessMarkdown(input);
  // 公式块留在列表项内容列（4 空格），后续正文也保留缩进，不会被当成缩进代码块
  assert(out.includes("    $$\n    \\frac{1}{\\sqrt{2\\pi} \\cdot \\frac{1}{\\sqrt{2}}} = \\frac{1}{\\sqrt{\\pi}}\n    $$"));
  assert(out.includes("    所以：$A e^{\\frac{1}{4}} = \\frac{1}{\\sqrt{\\pi}}$。"));
  assert(out.includes("    解得：**$A = \\frac{1}{\\sqrt{\\pi}} e^{-\\frac{1}{4}}$**。（第一空搞定！）"));
  assert(!/\n\$\$\n/.test(out.replace(/\n    \$\$/g, '')));
});

// TC-13: native multiline $$ block inside a list item keeps its indentation
test("TC-13: native $$ block inside a list item keeps indentation", () => {
  const input = `1.  已知：
    $$
    x^2
    $$
    所以 x = 0。`;
  const out = preprocessMarkdown(input);
  assert(out.includes("    $$\n    x^2\n    $$"));
  assert(out.includes("    所以 x = 0。"));
});

// TC-14: bare LaTeX environment inside a list item keeps indentation
test("TC-14: bare LaTeX env inside a list item keeps indentation", () => {
  const input = `1.  矩阵：
    \\begin{pmatrix}
1 & 0 \\\\
0 & 1
\\end{pmatrix}
    说明文字。`;
  const out = preprocessMarkdown(input);
  assert(out.includes("    $$\n    \\begin{pmatrix}\n    1 & 0 \\\\\n    0 & 1\n    \\end{pmatrix}\n    $$"));
  assert(out.includes("    说明文字。"));
});

// TC-15: Block math inside blockquote does not leak `>` into KaTeX and preserves quote
test("TC-15: Block math inside blockquote preserves blockquote and strips leading `>` from math", () => {
  const input = `按照极限的定义，就是要证明：

> 任给 \\(\\varepsilon>0\\)，只要 \\(x\\) 足够大，就有
> \\[
> \\left|\\frac{1}{x}\\int_0^x g(t)\\,dt\\right|<\\varepsilon.
> \\]

所以接下来所有操作，都是为了说明：`;
  const out = preprocessMarkdown(input);
  assert(out.includes("> $$"));
  assert(out.includes("> \\left|\\frac{1}{x}\\int_0^x g(t)\\,dt\\right|<\\varepsilon."));
  assert(!out.includes("<\\varepsilon. >"));
});

// TC-16: Block math in middle of multi-paragraph blockquote maintains continuous blockquote
test("TC-16: Block math inside blockquote maintains blockquote continuation without stray `>`", () => {
  const input = `> 解释：  
> 先提醒一个基本事实：  
> \\[
> \\left|\\int a(t)\\,dt\\right|\\le \\int |a(t)|\\,dt.
> \\]
> 也就是说，先积分再取绝对值，不会超过先取绝对值再积分。  
> 所以我们在 (3) 里把绝对值放进了积分里面。`;
  const out = preprocessMarkdown(input);
  assert(out.includes("> $$"));
  assert(out.includes("> \\left|\\int a(t)\\,dt\\right|\\le \\int |a(t)|\\,dt."));
  assert(!out.includes("dt. >"));
});

// TC-17: Math inside blockquote containing mathematical inequality `> 0` on new line must preserve `>`
test("TC-17: Math inside blockquote with mathematical inequality preserves `>` operator", () => {
  const input = `> \\[
> \\begin{aligned}
> a \\\\
> > 0
> \\end{aligned}
> \\]`;
  const out = preprocessMarkdown(input);
  assert(out.includes("> > 0"), "Must preserve math greater-than operator `> 0`");
});

// TC-18: Standalone LaTeX environment inside blockquote does not swallow newline
test("TC-18: Standalone LaTeX environment inside blockquote preserves preceding line text", () => {
  const input = `> 前置文本
> \\begin{matrix}
> 1
> \\end{matrix}
> 后续文本`;
  const out = preprocessMarkdown(input);
  assert(out.includes("> 前置文本\n"), "Must not swallow newline after preceding text");
  assert(out.includes("> $$\n> \\begin{matrix}"));
  assert(out.includes("> \\end{matrix}\n> $$"));
  assert(out.includes("> 后续文本"));
});

// TC-19: Mid-line \[ ... \] inside blockquote with trailing text keeps quote and separates text
test("TC-19: Mid-line \\[ ... \\] inside blockquote with trailing text stays valid", () => {
  const input = `> 结论：\\[ x = 1 \\] 显然成立`;
  const out = preprocessMarkdown(input);
  assert(out.includes("> 结论：\n>"));
  assert(out.includes("> $$\n> x = 1\n> $$"));
  assert(out.includes("\n>  显然成立"));
});

// TC-20: Unclosed streaming fenced code block must remain untouched
test("TC-20: Unclosed streaming fenced code block is protected from preprocessing", () => {
  const input = `正在生成代码：

\`\`\`bash
price=$50
echo "$HOME"
# ** not bold **
echo "\\(x\\) \\[y\\]"
\\begin{aligned}
a &= b
\\end{aligned}`;
  const out = preprocessMarkdown(input);
  assert.strictEqual(out, input);
});

// TC-21: Tilde fenced code blocks (closed and unclosed) are protected
test("TC-21: Tilde fenced code blocks are protected", () => {
  const closed = `~~~mermaid
flowchart TD
A["$50 ** x **"] --> B["\\(y\\)"]
~~~`;
  assert.strictEqual(preprocessMarkdown(closed), closed);

  const open = `~~~html
<div>$100 ** keep **</div>`;
  assert.strictEqual(preprocessMarkdown(open), open);
});

// TC-22: 4-backtick fence containing inner triple backticks is protected as one block
test("TC-22: 4-backtick fence containing inner triple backticks stays intact", () => {
  const input = `\`\`\`\`markdown
示例：
\`\`\`bash
echo "$50"
\`\`\`
价格是 $50 和 ** 空格 **
\`\`\`\``;
  const out = preprocessMarkdown(input);
  assert.strictEqual(out, input);
});

// TC-23: Fenced code blocks inside blockquotes (closed, unclosed, and implicit exit)
test("TC-23: Blockquote fenced code blocks are protected and close on quote exit", () => {
  const closed = `> \`\`\`mermaid
> flowchart TD
> A["$50 ** keep **"] --> B
> \`\`\``;
  assert.strictEqual(preprocessMarkdown(closed), closed);

  const open = `> \`\`\`bash
> price=$50
> echo "\\(x\\)"`;
  assert.strictEqual(preprocessMarkdown(open), open);

  const exited = `> \`\`\`bash
> price=$50
价格涨到 $100 了。`;
  const out = preprocessMarkdown(exited);
  assert(out.includes("> price=$50"), "Inside quote fence must stay untouched");
  assert(out.includes("价格涨到 \\$100 了。"), "Text after exiting blockquote must be processed normally");
});

console.log(`\n🎉 All ${passed} unit tests passed successfully!`);
