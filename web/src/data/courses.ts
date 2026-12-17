import type { CareerTrack, CategoryId, Course, IssuedCertificate } from "@/lib/types";

export const CATEGORIES: {
  id: CategoryId | "all";
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: "all",
    label: "All Tracks",
    shortLabel: "All",
    description: "Every structured YouTube course with AI Tutor and quizzes",
  },
  {
    id: "ai-ml",
    label: "AI & Deep Learning",
    shortLabel: "AI & ML",
    description: "Neural networks, backpropagation, transformers, and LLMs",
  },
  {
    id: "computer-science",
    label: "Computer Science",
    shortLabel: "CS & Algorithms",
    description: "Foundational computation, memory, and Google-grade DSA",
  },
  {
    id: "software-dev",
    label: "Software Engineering",
    shortLabel: "Web & Code",
    description: "JavaScript, TypeScript architectures, and production React",
  },
  {
    id: "devops-cloud",
    label: "Cloud & DevOps",
    shortLabel: "DevOps",
    description: "Docker containers, Kubernetes orchestration, and scaling",
  },
  {
    id: "data-science",
    label: "Data & SQL",
    shortLabel: "Data & SQL",
    description: "Statistical pipelines, exploratory data science, and SQL",
  },
  {
    id: "design-ux",
    label: "UI/UX & Product Design",
    shortLabel: "Design & UX",
    description: "Wireframing, component systems, and visual hierarchy in Figma",
  },
];

export const CURATED_COURSES: Course[] = [
  {
    slug: "deep-learning-llms-zero-to-gpt",
    title: "Deep Learning & Large Language Models: Zero to Building GPT",
    subtitle:
      "Master neural network intuition, scalar backpropagation in code, and transformer self-attention from first principles using curated lectures by Grant Sanderson and Andrej Karpathy.",
    category: "ai-ml",
    categoryLabel: "AI & Deep Learning",
    instructor: "3Blue1Brown & Andrej Karpathy",
    creatorHandle: "https://www.youtube.com/@AndrejKarpathy",
    partnerBadge: "Open AI Curriculum",
    level: "Intermediate",
    format: "Specialization Track",
    durationHours: 14,
    rating: 4.9,
    reviewCount: 18420,
    learnersCount: "142k learners",
    thumbnailUrl: "https://i.ytimg.com/vi/kCc8FmEb1nY/hqdefault.jpg",
    primaryYoutubeId: "aircAruvnKk",
    skills: [
      "Neural Networks",
      "Gradient Descent",
      "Backpropagation",
      "PyTorch",
      "Transformers",
      "Self-Attention",
    ],
    outcomes: [
      "Implement scalar autograd (micrograd) in pure Python without black-box frameworks",
      "Derive forward and backward passes for multi-layer perceptrons step-by-step",
      "Explain scaled dot-product attention, causal masking, and multi-head projections",
      "Train a character-level GPT language model and generate coherent text tokens",
    ],
    prerequisites: [
      "Basic Python syntax and high-school matrix/derivative intuition",
    ],
    salaryTrackRole: "AI & LLM Engineer",
    verifiedYoutubeUrl: "https://www.youtube.com/watch?v=kCc8FmEb1nY",
    modules: [
      {
        id: "dl-m1",
        title: "Module 1: Visual Intuition of Neural Networks & Optimization",
        summary:
          "Understand activations, weighted sums, cost landscapes, and gradient descent before touching code.",
        lessons: [
          {
            id: "dl-l1",
            title: "But What Is a Neural Network? (Deep Learning Chapter 1)",
            durationMinutes: 19,
            youtubeId: "aircAruvnKk",
            summary:
              "Breaks down handwritten digit recognition as a composition of layered transformations, edge detectors, weights, biases, and activation squashing.",
            chapters: [
              {
                label: "Layer structure & neuron activations",
                timeLabel: "02:30",
                seconds: 150,
                takeaway: "Each neuron holds an activation in [0, 1] driven by pixel intensity or prior features.",
              },
              {
                label: "Why hidden layers recognize sub-patterns",
                timeLabel: "06:10",
                seconds: 370,
                takeaway: "Intermediate layers combine edges into loops and strokes before classifying digits.",
              },
              {
                label: "Weighted sums, biases, and sigmoid/ReLU",
                timeLabel: "11:25",
                seconds: 685,
                takeaway: "Weights define sensitivity maps; bias sets the threshold for firing.",
              },
            ],
            quiz: [
              {
                id: "dl-l1-q1",
                prompt: "In an MLP layer, what is the exact role of adding a negative bias parameter before activation?",
                options: [
                  "It deletes redundant weights during forward propagation",
                  "It raises the threshold weighted sum required for the neuron to activate strongly",
                  "It converts regression outputs into discrete integer labels",
                  "It guarantees zero gradient vanishing across all layers",
                ],
                correctIndex: 1,
                explanation:
                  "A negative bias shifts the weighted sum down so the neuron only outputs high activation when positive evidence exceeds that threshold.",
                timestampRef: "11:25",
              },
              {
                id: "dl-l1-q2",
                prompt: "Why does stacking multiple hidden layers help classify visual digits like '8' vs '9'?",
                options: [
                  "Hierarchical composition: pixels -> edges -> loops/strokes -> full digit classes",
                  "Each hidden layer compresses images into 1-bit grayscale files",
                  "More layers remove the need for training labels entirely",
                  "Hidden layers bypass matrix multiplication in favor of lookup tables",
                ],
                correctIndex: 0,
                explanation:
                  "Deep layers decompose complex pixel spaces into composable visual abstractions.",
                timestampRef: "06:10",
              },
              {
                id: "dl-l1-q3",
                prompt: "How many parameters control a dense layer connecting 784 inputs to 16 hidden neurons (including biases)?",
                options: [
                  "784 + 16 = 800",
                  "784 * 16 = 12,544",
                  "784 * 16 + 16 = 12,560",
                  "16 * 16 = 256",
                ],
                correctIndex: 2,
                explanation:
                  "Every one of the 16 neurons connects to all 784 inputs (12,544 weights) plus 1 bias each (16 biases).",
                timestampRef: "13:40",
              },
            ],
          },
          {
            id: "dl-l2",
            title: "Gradient Descent & How Neural Networks Learn (Chapter 2)",
            durationMinutes: 21,
            youtubeId: "IHZwWFHWa-w",
            summary:
              "Connects squared error cost functions to negative gradient steps across high-dimensional parameter spaces and stochastic mini-batches.",
            chapters: [
              {
                label: "Defining the cost function over weights",
                timeLabel: "03:05",
                seconds: 185,
                takeaway: "Training turns learning into minimizing an explicit scalar error over training examples.",
              },
              {
                label: "Why the negative gradient indicates steepest descent",
                timeLabel: "08:40",
                seconds: 520,
                takeaway: "Each component of -grad(C) reveals both sign and magnitude of sensitivity for every weight.",
              },
              {
                label: "Stochastic mini-batches in practice",
                timeLabel: "16:15",
                seconds: 975,
                takeaway: "Sampling small shuffled mini-batches yields fast approximate descent steps.",
              },
            ],
            quiz: [
              {
                id: "dl-l2-q1",
                prompt: "What does a large positive component in the cost gradient dC/dw_i indicate?",
                options: [
                  "Increasing w_i will decrease loss rapidly",
                  "Decreasing w_i (stepping opposite the gradient) will reduce the cost",
                  "The weight has reached a global minimum and should stay frozen",
                  "The learning rate must be multiplied by zero",
                ],
                correctIndex: 1,
                explanation:
                  "Because dC/dw_i > 0 means cost increases with w_i, optimization steps in the negative direction -eta * dC/dw_i.",
                timestampRef: "08:40",
              },
              {
                id: "dl-l2-q2",
                prompt: "Why do practical deep learning pipelines compute gradients over mini-batches instead of the whole dataset per step?",
                options: [
                  "To intentionally corrupt labels as regularization",
                  "To make each parameter update orders of magnitude faster while averaging noisy steps",
                  "Because matrix multiplication cannot run on more than 32 rows",
                  "To eliminate floating-point precision requirements",
                ],
                correctIndex: 1,
                explanation:
                  "Stochastic mini-batches balance compute throughput per step with reliable downward progress.",
                timestampRef: "16:15",
              },
              {
                id: "dl-l2-q3",
                prompt: "Randomly initialized networks perform no better than chance until what happens?",
                options: [
                  "Cost gradients iteratively nudge high-leverage weights across mini-batches",
                  "Activations are manually hard-coded pixel by pixel",
                  "Biases are removed from the output softmax",
                  "Training examples are sorted alphabetically",
                ],
                correctIndex: 0,
                explanation:
                  "Iterative gradient updates align weights with discriminative patterns in labeled data.",
                timestampRef: "03:05",
              },
            ],
          },
        ],
      },
      {
        id: "dl-m2",
        title: "Module 2: Autograd Engines & Backpropagation in Code",
        summary:
          "Build Andrej Karpathy's micrograd scalar DAG engine and verify chain-rule gradients.",
        lessons: [
          {
            id: "dl-l3",
            title: "Building Micrograd: Autograd & Backpropagation Spelled Out",
            durationMinutes: 145,
            youtubeId: "VMj-3S1tku0",
            summary:
              "Constructs a scalar Value class supporting topological reverse-mode autodiff, tanh activations, Neuron/Layer/MLP abstractions, and gradient descent optimization.",
            chapters: [
              {
                label: "Derivatives intuitively & computational graphs",
                timeLabel: "08:20",
                seconds: 500,
                takeaway: "Every expression constructs a directed acyclic graph of local operations.",
              },
              {
                label: "Implementing Value._backward and chain rule accumulation",
                timeLabel: "52:10",
                seconds: 3130,
                takeaway: "Using += rather than = prevents overwriting gradients when a variable fans out.",
              },
              {
                label: "Topological sort & full MLP training loop",
                timeLabel: "98:00",
                seconds: 5880,
                takeaway: "Zeroing .grad before backward() avoids stale gradient buildup across epochs.",
              },
            ],
            quiz: [
              {
                id: "dl-l3-q1",
                prompt: "In micrograd, why must local gradients be accumulated with `+=` instead of assigned with `=`?",
                options: [
                  "Python floats require `+=` for memory garbage collection",
                  "When a single Value node feeds multiple downstream operations, chain rule contributions must sum",
                  "`+=` automatically clips exploding gradients",
                  "`=` only works inside PyTorch CUDA kernels",
                ],
                correctIndex: 1,
                explanation:
                  "By the multivariable chain rule, total sensitivity sums contributions along every outgoing edge in the computation graph.",
                timestampRef: "52:10",
              },
              {
                id: "dl-l3-q2",
                prompt: "What subtle training bug occurs if you forget `p.grad = 0` before calling `loss.backward()` on the next step?",
                options: [
                  "Forward weights reset to zero",
                  "Gradients from previous optimization steps stay accumulated, skewing the update direction",
                  "Topological sort enters an infinite loop",
                  "Learning rate doubles automatically",
                ],
                correctIndex: 1,
                explanation:
                  "Reverse-mode autodiff accumulates into `.grad`, so stale gradients contaminate subsequent parameter updates unless zeroed.",
                timestampRef: "98:00",
              },
              {
                id: "dl-l3-q3",
                prompt: "Why does `loss.backward()` traverse nodes in reverse topological order?",
                options: [
                  "Every downstream node's gradient must already be finalized before propagating upstream",
                  "It sorts weights by floating-point magnitude",
                  "Reverse order avoids needing local derivatives for multiplication",
                  "It reduces RAM usage of input tokens",
                ],
                correctIndex: 0,
                explanation:
                  "Reverse topological ordering guarantees all consumer nodes have contributed to `out.grad` before `out._backward()` runs.",
                timestampRef: "75:15",
              },
            ],
          },
        ],
      },
      {
        id: "dl-m3",
        title: "Module 3: Large Language Models & GPT From Scratch",
        summary:
          "Understand LLM scaling systems, tokenization, causal self-attention, and implement GPT in PyTorch.",
        lessons: [
          {
            id: "dl-l4",
            title: "Intro to Large Language Models: Architecture & Alignment",
            durationMinutes: 60,
            youtubeId: "zjkBMFhNj_g",
            summary:
              "Explains pretraining compression vs fine-tuning alignment, scaling laws, tool use, multimodality, and LLM security surfaces.",
            chapters: [
              {
                label: "Pretraining as internet lossy zip compression",
                timeLabel: "04:15",
                seconds: 255,
                takeaway: "Predicting the next token forces world knowledge into neural weights.",
              },
              {
                label: "Supervised fine-tuning (SFT) & RLHF assistant behavior",
                timeLabel: "18:40",
                seconds: 1120,
                takeaway: "Pretraining builds raw knowledge; post-training shapes helpful Q&A assistant format.",
              },
              {
                label: "System 1 vs System 2 thinking & tool use",
                timeLabel: "32:10",
                seconds: 1930,
                takeaway: "Combining search, Python interpreters, and tree-of-thought extends base next-token prediction.",
              },
            ],
            quiz: [
              {
                id: "dl-l4-q1",
                prompt: "In Andrej Karpathy's mental model, what is the primary transformation between Stage 1 (Pretraining) and Stage 2 (Fine-Tuning)?",
                options: [
                  "Pretraining converts weights from FP32 to INT4",
                  "Pretraining captures internet knowledge in a document completer; fine-tuning transforms it into an assistant",
                  "Fine-tuning deletes all pretraining weights and trains from scratch on 1,000 examples",
                  "Pretraining only handles CSS stylesheets while fine-tuning handles JSON",
                ],
                correctIndex: 1,
                explanation:
                  "Stage 1 learns raw representation across trillions of tokens; Stage 2/RLHF aligns style toward helpful assistant interaction.",
                timestampRef: "18:40",
              },
              {
                id: "dl-l4-q2",
                prompt: "Why does raw next-token generation resemble System 1 fast intuition rather than deliberate System 2 reasoning?",
                options: [
                  "Each token spends roughly a fixed compute budget regardless of problem difficulty",
                  "Transformers cannot run on GPUs",
                  "Tokenizers always discard numbers",
                  "Softmax outputs deterministic integers",
                ],
                correctIndex: 0,
                explanation:
                  "A single forward pass allocates uniform depth per emitted token unless augmented with scratchpad tokens or search.",
                timestampRef: "32:10",
              },
              {
                id: "dl-l4-q3",
                prompt: "What happens if an untrusted document retrieved by an LLM contains hidden instructions targeting the model?",
                options: [
                  "Prompt injection can hijack assistant tool calls and behavior",
                  "The GPU reboots safely",
                  "Cross-entropy loss drops to zero",
                  "Positional embeddings invert automatically",
                ],
                correctIndex: 0,
                explanation:
                  "Data and instructions share the same token stream, creating prompt-injection security risks.",
                timestampRef: "46:00",
              },
            ],
          },
          {
            id: "dl-l5",
            title: "Let's Build GPT: From Scratch, in Code, Spelled Out",
            durationMinutes: 116,
            youtubeId: "kCc8FmEb1nY",
            summary:
              "Builds a bigram baseline up through causal multi-head self-attention, residual blocks, LayerNorm, and dropout to train a Transformer decoder.",
            chapters: [
              {
                label: "Bigram baseline & batch/time tensor shapes (B, T, C)",
                timeLabel: "14:10",
                seconds: 850,
                takeaway: "Framing character generation over fixed context blocks `block_size`.",
              },
              {
                label: "The mathematical trick in causal self-attention",
                timeLabel: "42:10",
                seconds: 2530,
                takeaway: "Lower-triangular masking (`tril`) ensures token t attends strictly to tokens <= t.",
              },
              {
                label: "Scaling by 1/sqrt(head_size) & transformer residual blocks",
                timeLabel: "79:30",
                seconds: 4770,
                takeaway: "Dividing QK^T by sqrt(d_k) keeps softmax weights diffuse at initialization.",
              },
            ],
            quiz: [
              {
                id: "dl-l5-q1",
                prompt: "In autoregressive decoder attention, why do we fill upper-triangular attention logits with `-inf` prior to softmax?",
                options: [
                  "To increase GPU memory bandwidth",
                  "So future tokens receive 0 attention weight and never leak information backward during training",
                  "To convert multi-head attention into an RNN",
                  "To sort vocabulary tokens alphabetically",
                ],
                correctIndex: 1,
                explanation:
                  "exp(-inf) = 0 after softmax, strictly enforcing causal past-only token aggregation.",
                timestampRef: "42:10",
              },
              {
                id: "dl-l5-q2",
                prompt: "What happens if dot products Q @ K^T are NOT divided by sqrt(head_size) before softmax?",
                options: [
                  "Variance grows with head_size, saturating softmax toward one-hot spikes and starving gradients",
                  "Sequence length exceeds GPU VRAM immediately",
                  "Output logits become complex numbers",
                  "Residual connections disconnect",
                ],
                correctIndex: 0,
                explanation:
                  "Scaling preserves unit variance of attention logits regardless of head dimension.",
                timestampRef: "79:30",
              },
              {
                id: "dl-l5-q3",
                prompt: "What is the distinct role of Query, Key, and Value vectors emitted by each token?",
                options: [
                  "Query asks what I seek, Key advertises what I contain, Value provides what gets aggregated",
                  "Query stores labels, Key stores weights, Value stores bias",
                  "All three must be identical scalars",
                  "They encode ASCII character codes directly",
                ],
                correctIndex: 0,
                explanation:
                  "Affinity comes from Query-Key similarity; Value carries the information blended into the representation.",
                timestampRef: "62:20",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "cs50-computer-science-foundations",
    title: "CS50: Full Computer Science University Course",
    subtitle:
      "Build rigorous computational thinking from binary representation and C memory pointers up through algorithms, Python, SQL databases, and full-stack web architecture.",
    category: "computer-science",
    categoryLabel: "Computer Science",
    instructor: "David J. Malan (freeCodeCamp Archive)",
    creatorHandle: "https://www.youtube.com/@freecodecamp",
    partnerBadge: "University Open Track",
    level: "Beginner",
    format: "Full Course",
    durationHours: 25,
    rating: 4.9,
    reviewCount: 41200,
    learnersCount: "380k learners",
    thumbnailUrl: "https://i.ytimg.com/vi/8mAITcNt710/hqdefault.jpg",
    primaryYoutubeId: "8mAITcNt710",
    skills: [
      "Algorithms",
      "C Programming",
      "Memory & Pointers",
      "Data Structures",
      "Python",
      "SQL",
    ],
    outcomes: [
      "Reason cleanly about binary, ASCII/Unicode representation, and algorithmic complexity",
      "Trace heap/stack memory, pointers, linked lists, and hash tables in C",
      "Transition effortlessly from low-level C fundamentals into rapid Python & SQL apps",
      "Design secure client-server request flows with HTML, CSS, JavaScript, and Flask",
    ],
    prerequisites: ["No prior programming experience required"],
    salaryTrackRole: "Full-Stack Software Engineer",
    verifiedYoutubeUrl: "https://www.youtube.com/watch?v=8mAITcNt710",
    modules: [
      {
        id: "cs50-m1",
        title: "Module 1: Binary, Computational Thinking & C Foundations",
        summary:
          "From binary bits and Big-O search intuitions to writing compiled C programs safely.",
        lessons: [
          {
            id: "cs50-l1",
            title: "Computational Thinking, Binary Representation & C Basics",
            durationMinutes: 180,
            youtubeId: "8mAITcNt710",
            startSeconds: 0,
            endSeconds: 25200,
            summary:
              "Maps physical transistors and binary encoding to algorithms, loops, conditionals, and compiled C arrays.",
            chapters: [
              {
                label: "Binary, ASCII, and Unicode abstractions",
                timeLabel: "14:00",
                seconds: 840,
                takeaway: "Everything on computers reduces to contextual interpretations of 0s and 1s.",
              },
              {
                label: "Writing, compiling, and linking C programs",
                timeLabel: "115:00",
                seconds: 6900,
                takeaway: "Source code compiles to machine instructions before execution.",
              },
              {
                label: "Arrays, NUL-terminated strings, and command-line args",
                timeLabel: "240:00",
                seconds: 14400,
                takeaway: "C strings are contiguous char arrays ending with '\\0'.",
              },
            ],
            quiz: [
              {
                id: "cs50-l1-q1",
                prompt: "Why does every C string require one extra byte of allocation beyond its visible characters?",
                options: [
                  "For a trailing NUL character (`\\0`) marking where the string ends in memory",
                  "Because C strings double every vowel internally",
                  "To store CSS color styling",
                  "For automatic JSON escaping",
                ],
                correctIndex: 0,
                explanation:
                  "C lacks built-in string length metadata, relying on the `\\0` sentinel byte to terminate reads.",
                timestampRef: "240:00",
              },
              {
                id: "cs50-l1-q2",
                prompt: "In Big-O notation, why is binary search O(log n) vastly faster than linear search O(n) on 1 billion items?",
                options: [
                  "Binary search eliminates half the remaining sorted search space on every comparison",
                  "Binary search uses two CPU cores simultaneously",
                  "Linear search cannot operate on integers",
                  "Binary search caches answers before compilation",
                ],
                correctIndex: 0,
                explanation:
                  "Halving the search interval takes roughly 30 steps for 1 billion sorted items versus 1 billion checks.",
                timestampRef: "36:00",
              },
              {
                id: "cs50-l1-q3",
                prompt: "How can the exact same 8 bits `01000001` represent both `65` and the letter `'A'`?",
                options: [
                  "Software interprets identical binary values differently depending on data type context (int vs ASCII char)",
                  "Letters are stored on separate SSD chips",
                  "`'A'` actually requires 128 bits in ASCII",
                  "Compilers randomly hash binary values",
                ],
                correctIndex: 0,
                explanation:
                  "Data types tell the CPU and software how to interpret underlying binary patterns.",
                timestampRef: "14:00",
              },
            ],
          },
        ],
      },
      {
        id: "cs50-m2",
        title: "Module 2: Memory Pointers, Python Transition & Web Systems",
        summary:
          "Understand addresses/pointers, garbage collection trade-offs, SQL queries, and web applications.",
        lessons: [
          {
            id: "cs50-l2",
            title: "Pointers, Dynamic Memory, Python & Full-Stack Web Integration",
            durationMinutes: 210,
            youtubeId: "8mAITcNt710",
            startSeconds: 25200,
            summary:
              "Connects heap memory allocation and deallocation alongside hash tables to Python expressiveness, SQL schemas, and HTTP request handling.",
            chapters: [
              {
                label: "Hexadecimal addresses, `&` address-of, and `*` dereference",
                timeLabel: "420:00",
                seconds: 25200,
                takeaway: "Pointers store memory addresses enabling pass-by-reference mutation and linked nodes.",
              },
              {
                label: "Transitioning concepts into Python abstractions",
                timeLabel: "660:00",
                seconds: 39600,
                takeaway: "High-level runtime convenience trades away explicit byte-level memory control.",
              },
              {
                label: "HTTP, HTML/CSS, Flask routes, and SQL persistence",
                timeLabel: "900:00",
                seconds: 54000,
                takeaway: "Modern web apps unite frontend DOM state, stateless HTTP routes, and indexed relational tables.",
              },
            ],
            quiz: [
              {
                id: "cs50-l2-q1",
                prompt:
                  "What memory bug occurs when dynamically allocated heap memory (`malloc`) is never paired with explicit deallocation?",
                options: [
                  "A memory leak that exhausts available RAM in long-running processes",
                  "The CPU automatically clears it every millisecond",
                  "Strings become immutable integers",
                  "HTML refuses to parse CSS rules",
                ],
                correctIndex: 0,
                explanation:
                  "Unreleased heap allocations stay reserved until the process terminates.",
                timestampRef: "420:00",
              },
              {
                id: "cs50-l2-q2",
                prompt: "Why should web applications parameterize SQL queries rather than concatenating raw user input strings?",
                options: [
                  "To prevent SQL injection attacks from rewriting query syntax",
                  "Because SQL does not support spaces in text",
                  "To reduce HTML CSS specificity",
                  "To disable primary keys",
                ],
                correctIndex: 0,
                explanation:
                  "Prepared placeholders separate SQL command grammar from untrusted user data.",
                timestampRef: "780:00",
              },
              {
                id: "cs50-l2-q3",
                prompt: "Why do hash tables achieve near O(1) lookup while preserving lower collision risk with good hash functions?",
                options: [
                  "Deterministic hash keys map inputs straight to bucket indices, bounding chain length",
                  "Hash tables always sort every entry alphabetically on write",
                  "They store every item redundantly across 1,000 files",
                  "They execute binary search without sorting",
                ],
                correctIndex: 0,
                explanation:
                  "Direct indexing jumps immediately to a small bucket instead of scanning every element.",
                timestampRef: "540:00",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "python-and-machine-learning-track",
    title: "Python Programming & Applied Machine Learning",
    subtitle:
      "Go from zero Python syntax through functions, OOP, Pandas data frames, and training real predictive decision-tree models cleanly.",
    category: "ai-ml",
    categoryLabel: "AI & Deep Learning",
    instructor: "freeCodeCamp & Mosh Hamedani",
    creatorHandle: "https://www.youtube.com/@programmingwithmosh",
    partnerBadge: "Career Ready Track",
    level: "Beginner",
    format: "Specialization Track",
    durationHours: 10,
    rating: 4.8,
    reviewCount: 24910,
    learnersCount: "290k learners",
    thumbnailUrl: "https://i.ytimg.com/vi/7eh4d6sabA0/hqdefault.jpg",
    primaryYoutubeId: "rfscVS0vtbw",
    skills: [
      "Python 3",
      "Object-Oriented Code",
      "Pandas",
      "Scikit-Learn",
      "Model Evaluation",
    ],
    outcomes: [
      "Write modular Python scripts with clean data structures, error handling, and classes",
      "Load, inspect, and split CSV datasets cleanly into train/test splits",
      "Train and persist Scikit-Learn classifiers and inspect decision logic visually",
    ],
    prerequisites: ["Curiosity and basic computer comfort — no coding background required"],
    salaryTrackRole: "AI & LLM Engineer",
    verifiedYoutubeUrl: "https://www.youtube.com/watch?v=rfscVS0vtbw",
    modules: [
      {
        id: "pyml-m1",
        title: "Module 1: Core Python Engineering Fluency",
        summary:
          "Variables, control flow, dictionaries, file I/O, and classes taught systematically.",
        lessons: [
          {
            id: "pyml-l1",
            title: "Learn Python — Full Course for Beginners",
            durationMinutes: 266,
            youtubeId: "rfscVS0vtbw",
            summary:
              "Covers strings, lists, tuples, dictionaries, conditionals, loops, try/except safety, reading files, and Python classes.",
            chapters: [
              {
                label: "Strings, lists, tuples & dictionaries",
                timeLabel: "42:15",
                seconds: 2535,
                takeaway: "Use lists for ordered mutable collections and dicts for O(1) key-value lookup.",
              },
              {
                label: "Functions, loops, and exception safety",
                timeLabel: "118:00",
                seconds: 7080,
                takeaway: "Catch specific exceptions cleanly instead of broad silent `except:` blocks.",
              },
              {
                label: "Classes, objects & clean module design",
                timeLabel: "225:00",
                seconds: 13500,
                takeaway: "Classes pair stateful attributes with domain methods cleanly.",
              },
            ],
            quiz: [
              {
                id: "pyml-l1-q1",
                prompt: "What distinguishes a Python tuple `(10, 20)` from a list `[10, 20]`?",
                options: [
                  "Tuples are immutable once created, whereas lists allow in-place modification",
                  "Tuples can only store booleans",
                  "Lists cannot be indexed by position",
                  "Tuples run 100x slower by design",
                ],
                correctIndex: 0,
                explanation:
                  "Tuples lock element bindings against accidental mutation and can serve as dict keys.",
                timestampRef: "42:15",
              },
              {
                id: "pyml-l1-q2",
                prompt: "Why is catching a specific exception like `ValueError` safer than a bare `except:` clause?",
                options: [
                  "Bare `except:` swallows unexpected bugs or interrupts like KeyboardInterrupt silently",
                  "Specific exceptions convert strings into integers automatically",
                  "Bare `except:` is invalid Python 3 syntax",
                  "Specific exceptions skip finally cleanup",
                ],
                correctIndex: 0,
                explanation:
                  "Targeted handlers manage anticipated input errors without masking unrelated system faults.",
                timestampRef: "184:10",
              },
              {
                id: "pyml-l1-q3",
                prompt: "Inside a Python class method `def describe(self):`, what does `self` refer to?",
                options: [
                  "The specific instance object on which the method was invoked",
                  "The global Python interpreter process",
                  "A mandatory keyword required only for static functions",
                  "The filename of the module",
                ],
                correctIndex: 0,
                explanation:
                  "Python passes the calling instance explicitly as the first argument (`self`).",
                timestampRef: "225:00",
              },
            ],
          },
        ],
      },
      {
        id: "pyml-m2",
        title: "Module 2: Real Machine Learning Workflows in Scikit-Learn",
        summary:
          "Build and evaluate reproducible tabular ML models with train/test validation.",
        lessons: [
          {
            id: "pyml-l2",
            title: "Python Machine Learning End-to-End Tutorial",
            durationMinutes: 50,
            youtubeId: "7eh4d6sabA0",
            summary:
              "Walks through Jupyter workflows, splitting input features `X` and labels `y`, measuring accuracy on held-out test partitions, and persisting trained models.",
            chapters: [
              {
                label: "Cleaning datasets & separating features (X) vs target (y)",
                timeLabel: "11:30",
                seconds: 690,
                takeaway: "Drop the target label column from X so the model never leaks ground truth.",
              },
              {
                label: "Train/test splitting & honest accuracy scoring",
                timeLabel: "24:45",
                seconds: 1485,
                takeaway: "Evaluating on unseen test rows exposes overfitting before deployment.",
              },
              {
                label: "Persisting and reloading trained models with joblib",
                timeLabel: "36:20",
                seconds: 2180,
                takeaway: "Serialize fit artifacts once so inference requests avoid expensive retraining.",
              },
            ],
            quiz: [
              {
                id: "pyml-l2-q1",
                prompt: "Why must a dataset always be split into separate training and testing subsets before measuring accuracy?",
                options: [
                  "Testing on training rows rewards memorization rather than genuine generalization to unseen inputs",
                  "Scikit-Learn raises a syntax error if you evaluate on the training matrix",
                  "Splitting removes missing nulls automatically",
                  "Splitting doubles dataset row count",
                ],
                correctIndex: 0,
                explanation:
                  "Generalization can only be verified honestly on samples excluded during fitting.",
                timestampRef: "24:45",
              },
              {
                id: "pyml-l2-q2",
                prompt: "If you allocate 80% of data to training and 20% to testing across runs, why does small data show fluctuating accuracy?",
                options: [
                  "Random partitions vary sample difficulty, highlighting variance when datasets are small",
                  "Python floats change rounding rules randomly",
                  "CSV files re-sort themselves on read",
                  "Jupyter deletes 5% of rows per run",
                ],
                correctIndex: 0,
                explanation:
                  "Different 20% holdouts contain slightly easier or harder examples when total N is limited.",
                timestampRef: "29:10",
              },
              {
                id: "pyml-l2-q3",
                prompt: "Why save a fitted Scikit-Learn model with `joblib.dump`?",
                options: [
                  "To reload the trained estimator quickly in production services without retraining each time",
                  "To compress raw CSV data by 90%",
                  "To upload source code straight to YouTube",
                  "To bypass feature scaling requirements",
                ],
                correctIndex: 0,
                explanation:
                  "Decoupling offline training from fast online prediction makes inference reliable and scalable.",
                timestampRef: "36:20",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "full-stack-react-javascript",
    title: "Modern Full-Stack JavaScript & React Engineering",
    subtitle:
      "Master core JavaScript runtime semantics, closures, and asynchronous state before architecting interactive component interfaces in React.",
    category: "software-dev",
    categoryLabel: "Software Engineering",
    instructor: "Per Harald Borgen & Bob Ziroll",
    creatorHandle: "https://www.youtube.com/@freecodecamp",
    partnerBadge: "Frontend Specialist",
    level: "Beginner",
    format: "Specialization Track",
    durationHours: 15,
    rating: 4.8,
    reviewCount: 19840,
    learnersCount: "215k learners",
    thumbnailUrl: "https://i.ytimg.com/vi/bMknfKXIFA8/hqdefault.jpg",
    primaryYoutubeId: "PkZNo7MFNFg",
    skills: ["JavaScript ES6+", "React 19 Patterns", "Hooks & State", "REST APIs", "Component Architecture"],
    outcomes: [
      "Eliminate subtle JS coercion, scope, and reference-mutation bugs",
      "Build declarative React UIs powered by unidirectional props and clean hook state",
      "Synchronize external API fetches cleanly with effect lifecycles and local storage",
    ],
    prerequisites: ["Basic HTML tags and CSS selectors familiarity"],
    salaryTrackRole: "Full-Stack Software Engineer",
    verifiedYoutubeUrl: "https://www.youtube.com/watch?v=bMknfKXIFA8",
    modules: [
      {
        id: "jsre-m1",
        title: "Module 1: Core JavaScript Language Mastery",
        summary: "Strict equality, functions, closures, objects, and ES6 array transforms.",
        lessons: [
          {
            id: "jsre-l1",
            title: "Learn JavaScript — Full Course for Beginners",
            durationMinutes: 206,
            youtubeId: "PkZNo7MFNFg",
            summary:
              "Builds solid command over JS variables (`const`/`let`), lexical scope, strict comparisons, array mutation vs copying, and arrow/destructuring idioms.",
            chapters: [
              {
                label: "Strings, arrays & scope rules (`let` vs `var`)",
                timeLabel: "32:00",
                seconds: 1920,
                takeaway: "`let` and `const` enforce block scoping, preventing loop-variable leaks.",
              },
              {
                label: "Strict equality `===` vs coercive `==`",
                timeLabel: "74:15",
                seconds: 4455,
                takeaway: "Use `===` to prevent surprise truthy/type coercions (`'5' == 5`).",
              },
              {
                label: "Destructuring, rest/spread, and ES6 modules",
                timeLabel: "168:00",
                seconds: 10080,
                takeaway: "Spread cloning (`{ ...obj }`) creates shallow immutable updates cleanly.",
              },
            ],
            quiz: [
              {
                id: "jsre-l1-q1",
                prompt: "Why do modern codebases prefer `const` by default and `===` for comparisons?",
                options: [
                  "`const` prevents accidental binding reassignment, and `===` rejects implicit type coercion bugs",
                  "`const` freezes deeply nested arrays automatically",
                  "`===` only compares object memory sizes",
                  "`var` cannot be used inside functions",
                ],
                correctIndex: 0,
                explanation:
                  "Preventing unintended reassignment and implicit type conversion eliminates entire bug classes.",
                timestampRef: "74:15",
              },
              {
                id: "jsre-l1-q2",
                prompt: "What does `{ ...user, role: 'admin' }` create when updating state cleanly?",
                options: [
                  "A shallow copy of `user` with `role` overwritten while leaving the original reference intact",
                  "An in-place mutation of `user.role`",
                  "A serialized JSON string",
                  "A frozen Web Worker object",
                ],
                correctIndex: 0,
                explanation:
                  "Object spread preserves immutability invariants crucial for predictable UI state.",
                timestampRef: "168:00",
              },
              {
                id: "jsre-l1-q3",
                prompt: "What value is logged if you read a `let` variable outside the `if (...) { ... }` block where it was declared?",
                options: [
                  "A ReferenceError because `let` is strictly block-scoped",
                  "`null` automatically",
                  "The previous array element",
                  "`0` in strict mode",
                ],
                correctIndex: 0,
                explanation:
                  "Block scoping bounds variable visibility cleanly to `{ ... }` blocks.",
                timestampRef: "32:00",
              },
            ],
          },
        ],
      },
      {
        id: "jsre-m2",
        title: "Module 2: Declarative React Components & Hooks",
        summary: "Composability, controlled inputs, `useState`, and syncing external side effects.",
        lessons: [
          {
            id: "jsre-l2",
            title: "React Course — Beginner's Tutorial for React Library",
            durationMinutes: 715,
            youtubeId: "bMknfKXIFA8",
            summary:
              "Constructs reusable JSX components, maps data arrays cleanly with keys, updates React state without direct mutation, and orchestrates API side effects.",
            chapters: [
              {
                label: "Composable components, JSX & props flow",
                timeLabel: "58:00",
                seconds: 3480,
                takeaway: "Data flows top-down via props; UI stays a pure function of props and state.",
              },
              {
                label: "Functional `useState` updates & controlled forms",
                timeLabel: "285:00",
                seconds: 17100,
                takeaway: "Pass `(prev => ...)` whenever new state derives reliably from previous state.",
              },
              {
                label: "`useEffect` synchronization & dependency arrays",
                timeLabel: "510:00",
                seconds: 30600,
                takeaway: "Always list reactive dependencies accurately or synchronize event handlers cleanly.",
              },
            ],
            quiz: [
              {
                id: "jsre-l2-q1",
                prompt: "Why must a React component NEVER mutate an existing state array in place (e.g., calling `items.push(x); setItems(items)`)?",
                options: [
                  "React uses reference equality (`Object.is`), so the identical array reference skips re-rendering",
                  "Arrays in JSX only render strings, not objects",
                  "`push` throws a TypeError inside hooks",
                  "Props automatically overwrite mutated arrays",
                ],
                correctIndex: 0,
                explanation:
                  "Passing a brand-new array/object reference lets React detect changes cleanly and schedule UI updates.",
                timestampRef: "285:00",
              },
              {
                id: "jsre-l2-q2",
                prompt: "Why is using a loop index (`key={index}`) discouraged on lists whose items reorder or delete?",
                options: [
                  "Index keys bind internal DOM/component state to position rather than identity, causing stale UI state",
                  "Index keys throw compile-time errors in TypeScript",
                  "Numbers are invalid React key props",
                  "CSS flex order ignores numeric keys",
                ],
                correctIndex: 0,
                explanation:
                  "Stable unique IDs let React reconcile inserted, removed, and reordered items without corrupting input state.",
                timestampRef: "145:00",
              },
              {
                id: "jsre-l2-q3",
                prompt: "When updating state multiple times in a single event batch based on its current count, what pattern is safest?",
                options: [
                  "Callback updater `setCount(prev => prev + 1)`",
                  "Reading a mutable global variable outside the component",
                  "Direct DOM `.innerText` mutation",
                  "Nesting `useState` inside an `if` block",
                ],
                correctIndex: 0,
                explanation:
                  "Updater callbacks receive the latest queued state even across batched updates.",
                timestampRef: "295:00",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "cloud-native-docker-kubernetes",
    title: "Cloud-Native DevOps: Docker & Kubernetes Mastery",
    subtitle:
      "Package deterministic microservices into lightweight Docker containers and orchestrate resilient production clusters in Kubernetes with TechWorld with Nana.",
    category: "devops-cloud",
    categoryLabel: "Cloud & DevOps",
    instructor: "Nana Janashia (TechWorld with Nana)",
    creatorHandle: "https://www.youtube.com/@TechWorldwithNana",
    partnerBadge: "Cloud Engineering",
    level: "Intermediate",
    format: "Specialization Track",
    durationHours: 8,
    rating: 4.9,
    reviewCount: 15630,
    learnersCount: "178k learners",
    thumbnailUrl: "https://i.ytimg.com/vi/X48VuDVv0do/hqdefault.jpg",
    primaryYoutubeId: "3c-iBn73dDE",
    skills: ["Dockerfiles", "Multi-Container Compose", "Kubernetes Architecture", "Services & Ingress", "ConfigMaps & Secrets"],
    outcomes: [
      "Author lean layered Dockerfiles and optimize build layer caching",
      "Connect persistent Postgres/Redis volumes and isolated bridge networks",
      "Deploy auto-healing Kubernetes Pods behind ClusterIP/LoadBalancer Services and Ingress",
    ],
    prerequisites: ["Command line comfort and introductory backend web familiarity"],
    salaryTrackRole: "DevOps & Kubernetes Architect",
    verifiedYoutubeUrl: "https://www.youtube.com/watch?v=3c-iBn73dDE",
    modules: [
      {
        id: "dk-m1",
        title: "Module 1: Containerization & Docker Compose Workflows",
        summary: "Images vs containers, Dockerfile layer caching, registries, and volumes.",
        lessons: [
          {
            id: "dk-l1",
            title: "Docker Tutorial for Beginners (Full 3-Hour Course)",
            durationMinutes: 166,
            youtubeId: "3c-iBn73dDE",
            summary:
              "Clarifies OS-level container isolation vs heavy VMs, building reproducible images with Dockerfile, debugging containers, and orchestrating multi-service Compose stacks.",
            chapters: [
              {
                label: "Containers vs Virtual Machines & host kernel sharing",
                timeLabel: "08:40",
                seconds: 520,
                takeaway: "Containers share the Linux kernel while isolating user-space filesystems and dependencies.",
              },
              {
                label: "Building Dockerfiles & layer cache ordering",
                timeLabel: "78:00",
                seconds: 4680,
                takeaway: "Copy `package.json` and install deps BEFORE copying changing app source to maximize build cache hits.",
              },
              {
                label: "Docker Volumes for stateful database durability",
                timeLabel: "132:00",
                seconds: 7920,
                takeaway: "Named volumes outlive destroyed containers so Postgres data persists across upgrades.",
              },
            ],
            quiz: [
              {
                id: "dk-l1-q1",
                prompt: "Why is `COPY package*.json ./` + `RUN npm ci` placed BEFORE `COPY . .` in a well-written Dockerfile?",
                options: [
                  "So Docker reuses the cached dependency layer whenever only application source files change",
                  "Because npm deletes all JavaScript files if copied early",
                  "Docker throws syntax errors if `.` is copied first",
                  "It encrypts container ports automatically",
                ],
                correctIndex: 0,
                explanation:
                  "Ordering less frequently modified instructions earlier maximizes immutable build layer reuse.",
                timestampRef: "78:00",
              },
              {
                id: "dk-l1-q2",
                prompt: "What happens to database records written inside a standard container's writable layer when that container is removed (`docker rm`)?",
                options: [
                  "All ephemeral container filesystem changes are lost unless backed by a persistent Volume or bind mount",
                  "Docker automatically backs them up to Docker Hub",
                  "They permanently migrate into the base image",
                  "Containers refuse to remove until empty",
                ],
                correctIndex: 0,
                explanation:
                  "Explicit persistent volumes decouple database state from disposable compute instances.",
                timestampRef: "132:00",
              },
              {
                id: "dk-l1-q3",
                prompt: "Why do Docker containers boot in milliseconds compared to full Virtual Machines?",
                options: [
                  "Containers virtualize only the application layer over the shared host OS kernel instead of booting a full guest OS",
                  "Containers ignore TCP/IP networking rules",
                  "Containers compile Node.js into BIOS assembly",
                  "VMs cannot run on Linux servers",
                ],
                correctIndex: 0,
                explanation:
                  "Namespace + cgroup isolation avoids redundant guest kernel startup overhead.",
                timestampRef: "08:40",
              },
            ],
          },
        ],
      },
      {
        id: "dk-m2",
        title: "Module 2: Production Orchestration with Kubernetes",
        summary: "Pods, Deployments, ReplicaSets, Services, Ingress routing, and StatefulSets.",
        lessons: [
          {
            id: "dk-l2",
            title: "Kubernetes Tutorial for Beginners (Full 4-Hour Course)",
            durationMinutes: 237,
            youtubeId: "X48VuDVv0do",
            summary:
              "Master control-plane scheduling, declarative YAML manifests, stable Service DNS endpoints over ephemeral Pod IPs, ConfigMaps/Secrets, and rolling updates.",
            chapters: [
              {
                label: "Nodes, Pods, Deployments & ReplicaSet self-healing",
                timeLabel: "18:00",
                seconds: 1080,
                takeaway: "Manage Deployments rather than bare Pods so K8s reconciles crashes automatically.",
              },
              {
                label: "Services (`ClusterIP` vs `LoadBalancer`) & Ingress routing",
                timeLabel: "84:00",
                seconds: 5040,
                takeaway: "Pod IPs change on restart; Services give stable DNS endpoints matching label selectors.",
              },
              {
                label: "ConfigMaps, Secrets & StatefulSets",
                timeLabel: "152:00",
                seconds: 9120,
                takeaway: "Externalize configuration outside images and separate Secrets cleanly from public ConfigMaps.",
              },
            ],
            quiz: [
              {
                id: "dk-l2-q1",
                prompt: "Why do microservices communicate via Kubernetes Service DNS names rather than connecting straight to Pod IP addresses?",
                options: [
                  "Pod IPs are ephemeral and change on every reschedule or rolling deploy, whereas Service endpoints track healthy Pod labels automatically",
                  "Pods do not have IP addresses in Kubernetes",
                  "Services encrypt every JSON payload with RSA-4096 automatically",
                  "Pod IPs can only receive UDP traffic",
                ],
                correctIndex: 0,
                explanation:
                  "Services provide a durable virtual IP and DNS abstraction across dynamic Pod lifecycles.",
                timestampRef: "84:00",
              },
              {
                id: "dk-l2-q2",
                prompt: "Which Kubernetes workload object should manage replicated databases needing stable pod identities and dedicated persistent storage?",
                options: [
                  "StatefulSet",
                  "Stateless CronJob",
                  "Empty ConfigMap",
                  "Single-container ReplicaSet with emptyDir",
                ],
                correctIndex: 0,
                explanation:
                  "StatefulSets guarantee ordered Pod naming, stable network identities, and per-pod PVCs.",
                timestampRef: "178:00",
              },
              {
                id: "dk-l2-q3",
                prompt: "What happens if a worker node fails while running Pods controlled by a Deployment with `replicas: 3`?",
                options: [
                  "The Control Plane detects the drift and schedules replacement Pods on healthy nodes to restore 3 replicas",
                  "The entire cluster shuts down safely",
                  "Service labels delete themselves",
                  "Docker Hub automatically builds a new image",
                ],
                correctIndex: 0,
                explanation:
                  "Kubernetes continuously reconciles desired declarative replica state against live cluster state.",
                timestampRef: "42:00",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "data-science-sql-analytics",
    title: "Data Science, Statistics & Relational SQL Mastery",
    subtitle:
      "Combine principled data science methodology, descriptive statistics, and expressive relational SQL querying to drive evidence-backed business decisions.",
    category: "data-science",
    categoryLabel: "Data & SQL",
    instructor: "Barton Poulson & Mike Dane",
    creatorHandle: "https://www.youtube.com/@freecodecamp",
    partnerBadge: "Analytics Certificate",
    level: "Beginner",
    format: "Specialization Track",
    durationHours: 11,
    rating: 4.8,
    reviewCount: 14180,
    learnersCount: "194k learners",
    thumbnailUrl: "https://i.ytimg.com/vi/HXV3zeQKqGY/hqdefault.jpg",
    primaryYoutubeId: "ua-CiDNNj30",
    skills: ["Data Science Workflow", "Descriptive Statistics", "Relational Schemas", "SQL Joins & Aggregations", "Data Modeling"],
    outcomes: [
      "Frame ambiguous business questions into falsifiable analytical hypotheses",
      "Spot misleading summary statistics (mean vs median outliers, Simpson's paradox)",
      "Write normalized SQL table schemas, inner/left joins, nested queries, and `GROUP BY` metrics",
    ],
    prerequisites: ["Spreadsheets comfort — no coding prerequisites required"],
    salaryTrackRole: "Data & Analytics Engineer",
    verifiedYoutubeUrl: "https://www.youtube.com/watch?v=HXV3zeQKqGY",
    modules: [
      {
        id: "dsql-m1",
        title: "Module 1: Foundations of Data Science & Statistical Intuition",
        summary: "From exploratory visuals and distributions to correlation vs causation rigor.",
        lessons: [
          {
            id: "dsql-l1",
            title: "Learn Data Science — Complete Beginner Curriculum",
            durationMinutes: 353,
            youtubeId: "ua-CiDNNj30",
            summary:
              "Connects problem framing, exploratory distributions, robust central-tendency summaries, variance, and machine-learning intuition.",
            chapters: [
              {
                label: "The data science pathway & visualization habits",
                timeLabel: "22:00",
                seconds: 1320,
                takeaway: "Plot raw distributions before summarizing — aggregate averages conceal multimodal patterns.",
              },
              {
                label: "Mean vs Median sensitivity under skewed distributions",
                timeLabel: "112:00",
                seconds: 6720,
                takeaway: "Salary and revenue data are right-skewed; median resists extreme outlier distortion.",
              },
              {
                label: "Confounding variables & experimental validation",
                timeLabel: "245:00",
                seconds: 14700,
                takeaway: "Strong correlation alone never proves causal intervention impact.",
              },
            ],
            quiz: [
              {
                id: "dsql-l1-q1",
                prompt: "When analyzing household incomes across a metro area with a few billionaires, why is the median preferred over the mean?",
                options: [
                  "The mean gets pulled drastically upward by extreme right-tail outliers, whereas the median tracks the typical household",
                  "Medians cannot contain decimal points",
                  "Means only work on categorical columns",
                  "Medians automatically drop negative salaries",
                ],
                correctIndex: 0,
                explanation:
                  "The 50th percentile reflects middle purchasing reality under heavily skewed distributions.",
                timestampRef: "112:00",
              },
              {
                id: "dsql-l1-q2",
                prompt: "Why do data scientists start with exploratory scatterplots and histograms before modeling?",
                options: [
                  "Visual inspection exposes missing-value codes, skewness, outliers, and clusters hidden inside summary tables",
                  "Databases require charts to enable SQL SELECT",
                  "Scatterplots automatically compute gradient descent",
                  "Histograms normalize schema foreign keys",
                ],
                correctIndex: 0,
                explanation:
                  "Anscombe's Quartet proves vastly different distributions can share identical means and correlations.",
                timestampRef: "22:00",
              },
              {
                id: "dsql-l1-q3",
                prompt: "What validates causal effect far more reliably than passive observational correlation?",
                options: [
                  "Controlled randomized experiments (A/B testing) isolating the treatment",
                  "Collecting more columns with identical units",
                  "Switching from bar charts to pie charts",
                  "Sorting tables descending by ID",
                ],
                correctIndex: 0,
                explanation:
                  "Randomization balances unobserved confounders across treatment and control cohorts.",
                timestampRef: "245:00",
              },
            ],
          },
        ],
      },
      {
        id: "dsql-m2",
        title: "Module 2: Relational Databases & Expressive SQL",
        summary: "Keys, normalization, aggregations, wildcards, and multi-table joins.",
        lessons: [
          {
            id: "dsql-l2",
            title: "SQL Tutorial — Full Database Course for Beginners",
            durationMinutes: 260,
            youtubeId: "HXV3zeQKqGY",
            summary:
              "Builds normalized multi-table schemas with Primary/Foreign Keys, filters rows accurately, computes grouped KPI aggregations, and joins relational datasets.",
            chapters: [
              {
                label: "Primary keys, Foreign keys & relational integrity",
                timeLabel: "44:00",
                seconds: 2640,
                takeaway: "Foreign keys guarantee child records reference valid existing parent rows.",
              },
              {
                label: "Filtering, `GROUP BY` aggregations & `HAVING`",
                timeLabel: "136:00",
                seconds: 8160,
                takeaway: "`WHERE` filters raw rows before aggregation; `HAVING` filters grouped totals afterward.",
              },
              {
                label: "`INNER JOIN` vs `LEFT JOIN` semantics",
                timeLabel: "184:00",
                seconds: 11040,
                takeaway: "`LEFT JOIN` preserves left-table rows even when no matching right-table row exists.",
              },
            ],
            quiz: [
              {
                id: "dsql-l2-q1",
                prompt: "If you want ALL customers listed along with their order count (including customers with 0 orders), which join is required?",
                options: [
                  "`LEFT JOIN` from `customers` to `orders`",
                  "`INNER JOIN` between `customers` and `orders`",
                  "A comma cross-join without `ON`",
                  "`DELETE CASCADE` on `orders`",
                ],
                correctIndex: 0,
                explanation:
                  "`INNER JOIN` drops customers lacking matching orders; `LEFT JOIN` preserves them with NULL order fields.",
                timestampRef: "184:00",
              },
              {
                id: "dsql-l2-q2",
                prompt: "Why must a condition on `COUNT(*) > 5` be placed in `HAVING` instead of `WHERE`?",
                options: [
                  "`WHERE` filters individual rows before `GROUP BY` buckets exist; `HAVING` evaluates post-aggregation groups",
                  "`WHERE` only parses string equality",
                  "`HAVING` runs prior to `FROM`",
                  "`COUNT(*)` ignores numeric inequalities",
                ],
                correctIndex: 0,
                explanation:
                  "Logical SQL evaluation resolves `FROM -> WHERE -> GROUP BY -> HAVING -> SELECT -> ORDER BY`.",
                timestampRef: "136:00",
              },
              {
                id: "dsql-l2-q3",
                prompt: "What protects a table against accidental full-table overwrites during `UPDATE` or `DELETE`?",
                options: [
                  "Always scoping with a verified `WHERE` primary-key predicate inside transactions",
                  "Using `SELECT *` afterward",
                  "Naming columns in uppercase",
                  "Storing numbers as VARCHAR",
                ],
                correctIndex: 0,
                explanation:
                  "Unfiltered `UPDATE`/`DELETE` statements modify every row in the table.",
                timestampRef: "88:00",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "product-ui-ux-figma-systems",
    title: "Product UI/UX Design, Wireframing & Figma Systems",
    subtitle:
      "Design clear high-trust digital products by bridging user research, information architecture, spacing systems, WCAG contrast, and interactive Figma components.",
    category: "design-ux",
    categoryLabel: "UI/UX & Product Design",
    instructor: "AJ Smart / freeCodeCamp Design",
    creatorHandle: "https://www.youtube.com/@freecodecamp",
    partnerBadge: "Design Systems",
    level: "Beginner",
    format: "Full Course",
    durationHours: 6,
    rating: 4.8,
    reviewCount: 9840,
    learnersCount: "112k learners",
    thumbnailUrl: "https://i.ytimg.com/vi/c9Wg6Cb_YlU/hqdefault.jpg",
    primaryYoutubeId: "c9Wg6Cb_YlU",
    skills: ["UX Research", "Wireframing", "Figma Components", "Design Tokens", "Contrast & Accessibility"],
    outcomes: [
      "Audit visual hierarchy using contrast, typography scales, and whitespace rhythm",
      "Translate low-fidelity user flows into structured Figma component variants",
      "Ship accessible WCAG AA UI patterns with clear empty, error, and interactive states",
    ],
    prerequisites: ["None — works directly inside Figma's browser workspace"],
    salaryTrackRole: "Product UI/UX Designer",
    verifiedYoutubeUrl: "https://www.youtube.com/watch?v=c9Wg6Cb_YlU",
    modules: [
      {
        id: "ux-m1",
        title: "Module 1: Information Architecture, Flows & Component UI",
        summary: "User mental models, wireframes, layout grids, typography, and prototyping in Figma.",
        lessons: [
          {
            id: "ux-l1",
            title: "UI / UX Design Tutorial — Wireframe, Mockup & Design in Figma",
            durationMinutes: 100,
            youtubeId: "c9Wg6Cb_YlU",
            summary:
              "Guides from initial discovery questions and low-fidelity wireframes to Auto Layout tokens, accessible contrast ratios, and clickable Figma prototypes.",
            chapters: [
              {
                label: "Distinguishing UX flow architecture vs UI visual polish",
                timeLabel: "05:45",
                seconds: 345,
                takeaway: "UX resolves task structure and user friction; UI crafts visual affordances and clarity.",
              },
              {
                label: "Spacing grids, typographic hierarchy & contrast discipline",
                timeLabel: "32:10",
                seconds: 1930,
                takeaway: "Consistent 4px/8px spatial rhythms eliminate visual clutter instantly.",
              },
              {
                label: "Reusable Figma components & interactive prototypes",
                timeLabel: "64:00",
                seconds: 3840,
                takeaway: "Component instances propagate system updates cleanly without manual drift.",
              },
            ],
            quiz: [
              {
                id: "ux-l1-q1",
                prompt: "Why should teams validate core user journeys with low-fidelity wireframes before high-craft visual styling?",
                options: [
                  "Testing layout and information flow early prevents wasting days polishing the wrong interaction model",
                  "Wireframes automatically generate TypeScript APIs",
                  "Figma forbids adding colors before frame 10",
                  "Users cannot read sans-serif typography on wireframes",
                ],
                correctIndex: 0,
                explanation:
                  "Separating structural validation from visual polish keeps iteration fast and objective.",
                timestampRef: "18:00",
              },
              {
                id: "ux-l1-q2",
                prompt: "What ensures readable hierarchy and accessibility across text surfaces regardless of light or dark mode?",
                options: [
                  "Maintaining >= 4.5:1 WCAG contrast ratio plus deliberate weight/size scale steps",
                  "Decreasing line-height to 1.0 on paragraphs",
                  "Making every label pure #000000 without spacing",
                  "Using hover tooltips for critical button names",
                ],
                correctIndex: 0,
                explanation:
                  "Strong contrast plus clear size/weight differentiation aids legibility across screens and abilities.",
                timestampRef: "32:10",
              },
              {
                id: "ux-l1-q3",
                prompt: "How do Figma Variants and Auto Layout improve production engineering handoff?",
                options: [
                  "They encode responsive padding and interactive states (default/hover/disabled) systematically like real code components",
                  "They hide spacing values from developer inspection",
                  "They remove keyboard focus outlines",
                  "They force fixed pixel widths everywhere",
                ],
                correctIndex: 0,
                explanation:
                  "Design tokens and structured variants map cleanly 1-to-1 into UI component props.",
                timestampRef: "64:00",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "data-structures-algorithms-interview",
    title: "Data Structures & Algorithms: Google Engineering Prep",
    subtitle:
      "Master arrays, linked stacks/queues, priority heaps, balanced trees, union-find, and hash tables with clean time/space invariants from a former Google engineer.",
    category: "computer-science",
    categoryLabel: "Computer Science",
    instructor: "William Fiset (freeCodeCamp)",
    creatorHandle: "https://www.youtube.com/@freecodecamp",
    partnerBadge: "FAANG Interview Prep",
    level: "Intermediate",
    format: "Full Course",
    durationHours: 9,
    rating: 4.9,
    reviewCount: 21350,
    learnersCount: "165k learners",
    thumbnailUrl: "https://i.ytimg.com/vi/RBSGKlAvoiM/hqdefault.jpg",
    primaryYoutubeId: "RBSGKlAvoiM",
    skills: ["Complexity Analysis", "Stacks & Queues", "Binary Heaps", "Union-Find", "Trees & Hashing"],
    outcomes: [
      "Select optimal structures under latency and memory constraints cleanly",
      "Trace binary heapify, O(alpha(n)) Disjoint Set path compression, and hash collision policies",
      "Defend worst-case vs amortized complexity bounds clearly in technical interviews",
    ],
    prerequisites: ["Comfort writing loops and basic objects/classes in any language"],
    salaryTrackRole: "Full-Stack Software Engineer",
    verifiedYoutubeUrl: "https://www.youtube.com/watch?v=RBSGKlAvoiM",
    modules: [
      {
        id: "dsa-m1",
        title: "Module 1: Linear Structures, Priority Queues & Balanced Trees",
        summary: "Dynamic arrays, amortized resizing, heaps, union-find, and hash table mechanics.",
        lessons: [
          {
            id: "dsa-l1",
            title: "Data Structures Easy to Advanced — Complete Engineering Guide",
            durationMinutes: 483,
            youtubeId: "RBSGKlAvoiM",
            summary:
              "Pairs clear invariant diagrams with production code for dynamic arrays, doubly linked lists, binary min-heaps, Disjoint Sets, BSTs, and open-addressing hash tables.",
            chapters: [
              {
                label: "Static vs Dynamic Arrays & amortized O(1) append",
                timeLabel: "16:20",
                seconds: 980,
                takeaway: "Doubling capacity keeps N appends linear overall even though rare resizes copy items.",
              },
              {
                label: "Binary Heaps & O(log n) priority polling",
                timeLabel: "134:00",
                seconds: 8040,
                takeaway: "Array-backed heap trees locate children at 2i+1 and 2i+2 with zero pointer overhead.",
              },
              {
                label: "Union-Find with path compression & balanced BSTs",
                timeLabel: "252:00",
                seconds: 15120,
                takeaway: "Path compression flattens set trees, powering fast Kruskal MST & connectivity checks.",
              },
            ],
            quiz: [
              {
                id: "dsa-l1-q1",
                prompt: "In an array-backed Binary Heap where root index is `0`, where are the left and right children of node `i` located?",
                options: [
                  "`2i + 1` and `2i + 2`",
                  "`i + 1` and `i + 2`",
                  "`i / 2` and `i * 3`",
                  "Randomly hashed bucket indices",
                ],
                correctIndex: 0,
                explanation:
                  "Complete binary trees pack level-by-level into contiguous array indices cleanly without child pointers.",
                timestampRef: "134:00",
              },
              {
                id: "dsa-l1-q2",
                prompt: "Why does dynamic array append achieve O(1) amortized cost when doubling capacity on overflow?",
                options: [
                  "Doubling happens exponentially less often, so total copy work over n appends stays proportional to n",
                  "Dynamic arrays never allocate memory on the heap",
                  "CPU caches skip copying integers above 1024",
                  "Elements are stored reversed",
                ],
                correctIndex: 0,
                explanation:
                  "Geometric capacity growth amortizes occasional O(n) reallocations across n insertions.",
                timestampRef: "22:00",
              },
              {
                id: "dsa-l1-q3",
                prompt: "How does Path Compression accelerate Union-Find (`find(x)`) queries?",
                options: [
                  "It points visited nodes along the lookup chain directly toward the component root",
                  "It converts every graph edge into an unbalanced linked list",
                  "It removes cycles permanently from input graphs",
                  "It hashes vertices modulo a prime",
                ],
                correctIndex: 0,
                explanation:
                  "Flattening trees during lookups brings future union/find operations down to inverse-Ackermann amortized cost.",
                timestampRef: "252:00",
              },
            ],
          },
        ],
      },
    ],
  },
];

export const CAREER_TRACKS: CareerTrack[] = [
  {
    id: "ai-llm-engineer",
    title: "AI & LLM Systems Engineer",
    roleCategory: "AI & ML",
    summary:
      "Transition from foundational Python and visual calculus into building autograd engines and causal Transformer models from scratch.",
    medianSalaryUsd: 158000,
    openJobsCount: "48,200+ benchmark roles",
    hoursRequired: 24,
    skills: ["Python", "PyTorch", "Backprop", "Transformers", "Prompt/RAG Safety"],
    courseSlugs: ["python-and-machine-learning-track", "deep-learning-llms-zero-to-gpt"],
  },
  {
    id: "fullstack-engineer",
    title: "Full-Stack Software Engineer",
    roleCategory: "Software Engineering",
    summary:
      "Pair CS fundamentals and Google-grade Data Structures with modern JavaScript, React architecture, and production web craft.",
    medianSalaryUsd: 134000,
    openJobsCount: "92,500+ benchmark roles",
    hoursRequired: 49,
    skills: ["CS Fundamentals", "JavaScript", "React", "Algorithms", "HTTP & SQL"],
    courseSlugs: [
      "cs50-computer-science-foundations",
      "full-stack-react-javascript",
      "data-structures-algorithms-interview",
    ],
  },
  {
    id: "devops-architect",
    title: "Cloud-Native & Kubernetes Engineer",
    roleCategory: "Cloud & DevOps",
    summary:
      "Containerize services reproducibly with Docker, wire Compose networks, and operate self-healing Kubernetes deployments.",
    medianSalaryUsd: 142000,
    openJobsCount: "39,400+ benchmark roles",
    hoursRequired: 33,
    skills: ["Docker", "Kubernetes", "Services & Ingress", "Linux Networking", "CI/CD"],
    courseSlugs: ["cloud-native-docker-kubernetes", "cs50-computer-science-foundations"],
  },
  {
    id: "data-analytics-engineer",
    title: "Data & Analytics Engineer",
    roleCategory: "Data & SQL",
    summary:
      "Turn noisy organizational data into statistically rigorous reports using normalized SQL schemas, joins, and exploratory rigor.",
    medianSalaryUsd: 118000,
    openJobsCount: "61,800+ benchmark roles",
    hoursRequired: 21,
    skills: ["SQL Joins", "Statistics", "Python", "Data Modeling", "Hypothesis Testing"],
    courseSlugs: ["data-science-sql-analytics", "python-and-machine-learning-track"],
  },
  {
    id: "product-designer",
    title: "Product UI/UX Designer",
    roleCategory: "Design & Product",
    summary:
      "Build cohesive design systems in Figma grounded in user journeys, WCAG accessibility, and frontend component ergonomics.",
    medianSalaryUsd: 114000,
    openJobsCount: "27,600+ benchmark roles",
    hoursRequired: 21,
    skills: ["Figma", "Wireframing", "WCAG Accessibility", "React Handoff", "Design Tokens"],
    courseSlugs: ["product-ui-ux-figma-systems", "full-stack-react-javascript"],
  },
];

export const VERIFIED_DEMO_CERTIFICATES: Record<string, IssuedCertificate> = {
  "VEY-2027-DL01-KARPATHY": {
    certId: "VEY-2027-DL01-KARPATHY",
    sha256Hash: "8f4b2e9c1d7a6f305b4c8e2190d3a7f6c2e4b8d190a5c7e3f1b2d4a6c8e0f912",
    courseSlug: "deep-learning-llms-zero-to-gpt",
    courseTitle: "Deep Learning & Large Language Models: Zero to Building GPT",
    instructor: "3Blue1Brown & Andrej Karpathy",
    learnerName: "Alex Rivera",
    issuedAt: "2027-01-10T14:22:00Z",
    averageScore: 93,
    totalHours: 14,
    skills: ["Neural Networks", "Backpropagation", "PyTorch", "Transformers", "Self-Attention"],
    verifyPath: "/verify/VEY-2027-DL01-KARPATHY",
  },
  "VEY-2027-CS50-FOUNDATION": {
    certId: "VEY-2027-CS50-FOUNDATION",
    sha256Hash: "4e9a1c7d3b5f802e6a1c9d4b7f205a8e3c6d9f1b4a7c0e3d6f9b2a5c8e1d4f70",
    courseSlug: "cs50-computer-science-foundations",
    courseTitle: "CS50: Full Computer Science University Course",
    instructor: "David J. Malan (Harvard CS50)",
    learnerName: "Priya Nair",
    issuedAt: "2027-01-08T09:15:00Z",
    averageScore: 100,
    totalHours: 25,
    skills: ["Algorithms", "C Programming", "Memory & Pointers", "Python", "SQL"],
    verifyPath: "/verify/VEY-2027-CS50-FOUNDATION",
  },
};

export function getAllLessonsCount(course: Course): number {
  return course.modules.reduce((acc, mod) => acc + mod.lessons.length, 0);
}
