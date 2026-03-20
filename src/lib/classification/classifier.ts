import { z } from 'zod';
import OpenAI from 'openai';
import { Category } from '@prisma/client';

// Lazy-loaded OpenAI client
let openaiClient: OpenAI | null = null;

function getOpenAIClient(): OpenAI | null {
  if (!process.env.OPENAI_API_KEY) {
    return null;
  }
  if (!openaiClient) {
    openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }
  return openaiClient;
}

// Category keywords for rule-based classification
const CATEGORY_KEYWORDS: Record<Category, string[]> = {
  WEB_APP: [
    'react', 'next.js', 'vue', 'angular', 'svelte', 'website', 'web app',
    'frontend', 'ui', 'dashboard', 'spa', 'ssr', 'css', 'html',
    'tailwind', 'mui', 'chakra', 'shadcn', 'typescript', 'javascript',
  ],
  CLI_TOOL: [
    'cli', 'command line', 'terminal', 'console', 'shell', 'bash',
    'node.js script', 'python script', 'argparse', 'commander', 'yargs',
    'inquirer', 'oclif', 'typer', 'click',
  ],
  GAME: [
    'game', 'gaming', 'player', 'sprite', 'canvas', 'three.js', 'phaser',
    'unity', 'godot', 'unreal', 'gameplay', 'multiplayer', 'arcade',
    'puzzle', 'rpg', 'fps', 'strategy game',
  ],
  AI_ML: [
    'ai', 'machine learning', 'ml', 'deep learning', 'neural network',
    'gpt', 'llm', 'openai', 'anthropic', 'huggingface', 'tensorflow',
    'pytorch', 'keras', 'scikit-learn', 'nlp', 'computer vision',
    'transformer', 'embedding', 'rag', 'chatbot', 'assistant',
  ],
  DATA_VIS: [
    'visualization', 'd3', 'chart', 'graph', 'plot', 'dashboard',
    'analytics', 'metrics', 'data viz', 'infographic', 'matplotlib',
    'plotly', 'echarts', 'recharts', 'd3.js', 'observable',
  ],
  PRODUCTIVITY: [
    'productivity', 'tool', 'automation', 'workflow', 'task', 'todo',
    'notes', 'calendar', 'reminder', 'scheduler', 'organizer',
    'efficiency', 'time tracking', 'project management',
  ],
  MOBILE: [
    'mobile', 'ios', 'android', 'react native', 'flutter', 'swift',
    'kotlin', 'expo', 'mobile app', 'smartphone', 'tablet',
  ],
  LIBRARY: [
    'library', 'package', 'npm', 'pypi', 'sdk', 'api client',
    'framework', 'toolkit', 'module', 'plugin', 'extension',
  ],
  OTHER: [],
};

// Dependency patterns for classification
const DEPENDENCY_PATTERNS: Record<Category, string[]> = {
  WEB_APP: ['react', 'next', 'vue', 'angular', 'svelte', 'gatsby', 'remix'],
  CLI_TOOL: ['commander', 'yargs', 'inquirer', 'oclif', 'click', 'typer', 'argparse'],
  GAME: ['phaser', 'three', 'babylon', 'pixi', 'matter-js', 'cannon'],
  AI_ML: ['openai', 'anthropic', 'langchain', 'transformers', 'torch', 'tensorflow'],
  DATA_VIS: ['d3', 'plotly', 'recharts', 'echarts', 'chart.js', 'victory'],
  PRODUCTIVITY: ['electron', 'tauri', 'joplin', 'notion-api'],
  MOBILE: ['react-native', 'expo', 'flutter', 'capacitor'],
  LIBRARY: ['typescript', 'rollup', 'tsup', 'unbuild'],
  OTHER: [],
};

// Classification result schema
export const ClassificationResultSchema = z.object({
  category: z.nativeEnum(Category),
  confidence: z.number().min(0).max(1),
  tags: z.array(z.string()),
  source: z.enum(['rule', 'ai', 'fallback']),
});

export type ClassificationResult = z.infer<typeof ClassificationResultSchema>;

// Rule-based classifier (fast, no API cost)
export function classifyByRules(
  title: string,
  description: string,
  readme: string | null,
  dependencies: string[] = []
): { category: Category; confidence: number; tags: string[] } {
  const text = `${title} ${description} ${readme || ''}`.toLowerCase();
  const scores: Map<Category, number> = new Map();

  // Score each category
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    let score = 0;

    // Keyword matching
    for (const keyword of keywords) {
      const regex = new RegExp(`\\b${keyword}\\b`, 'gi');
      const matches = text.match(regex);
      if (matches) {
        score += matches.length * 0.5;
      }
    }

    // Dependency matching (higher weight)
    for (const dep of dependencies) {
      const depLower = dep.toLowerCase();
      if (DEPENDENCY_PATTERNS[category as Category]?.some(p => depLower.includes(p))) {
        score += 2;
      }
    }

    scores.set(category as Category, score);
  }

  // Find best match
  let bestCategory: Category = 'OTHER';
  let bestScore = 0;

  for (const [category, score] of scores) {
    if (score > bestScore) {
      bestScore = score;
      bestCategory = category;
    }
  }

  // Calculate confidence based on score
  const totalScore = Array.from(scores.values()).reduce((a, b) => a + b, 0);
  const confidence = totalScore > 0 ? bestScore / totalScore : 0;

  // Extract tags from text
  const tags = extractTags(text);

  return {
    category: bestCategory,
    confidence: Math.min(1, confidence),
    tags,
  };
}

// Extract potential tags from text
function extractTags(text: string): string[] {
  const tagPatterns = [
    // Technologies
    /\b(react|vue|angular|svelte|next\.js|typescript|python|rust|go|node\.js|deno)\b/gi,
    // Concepts
    /\b(api|rest|graphql|websocket|database|auth|oauth|jwt)\b/gi,
    // Features
    /\b(dashboard|chat|editor|viewer|generator|converter|analyzer)\b/gi,
  ];

  const tags = new Set<string>();

  for (const pattern of tagPatterns) {
    const matches = text.match(pattern);
    if (matches) {
      matches.forEach(m => tags.add(m.toLowerCase()));
    }
  }

  return Array.from(tags).slice(0, 10); // Limit to 10 tags
}

// AI-based classifier (more accurate, uses API)
export async function classifyByAI(
  title: string,
  description: string,
  readme: string | null,
  code?: string
): Promise<{ category: Category; confidence: number; tags: string[] }> {
  const openai = getOpenAIClient();
  if (!openai) {
    return {
      category: 'OTHER',
      confidence: 0.3,
      tags: [],
    };
  }

  const prompt = `Classify the following project into one of these categories:
- WEB_APP: Web applications, websites, SPAs
- CLI_TOOL: Command line tools, scripts
- GAME: Games, game-related projects
- AI_ML: AI/Machine Learning projects, chatbots, AI tools
- DATA_VIS: Data visualization, charts, dashboards
- PRODUCTIVITY: Productivity tools, automation, task management
- MOBILE: Mobile applications
- LIBRARY: Libraries, packages, SDKs
- OTHER: Anything that doesn't fit above

Project Title: ${title}
Description: ${description}
${readme ? `README excerpt: ${readme.substring(0, 2000)}` : ''}
${code ? `Code sample: ${code.substring(0, 1000)}` : ''}

Respond with a JSON object:
{
  "category": "CATEGORY_NAME",
  "confidence": 0.0-1.0,
  "tags": ["tag1", "tag2", ...]
}`;

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
      temperature: 0.3,
      max_tokens: 200,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('No response from AI');
    }

    const result = JSON.parse(content);

    return {
      category: result.category as Category,
      confidence: result.confidence,
      tags: result.tags || [],
    };
  } catch (error) {
    console.error('AI classification error:', error);
    return {
      category: 'OTHER',
      confidence: 0.3,
      tags: [],
    };
  }
}

// Main classification function with fallback strategy
export async function classifyProject(params: {
  title: string;
  description: string;
  readme?: string | null;
  dependencies?: string[];
  code?: string;
}): Promise<ClassificationResult> {
  const { title, description, readme, dependencies, code } = params;

  // Step 1: Try rule-based classification
  const ruleResult = classifyByRules(title, description, readme ?? null, dependencies);

  // If high confidence, use rule result
  if (ruleResult.confidence >= 0.8) {
    return {
      category: ruleResult.category,
      confidence: ruleResult.confidence,
      tags: ruleResult.tags,
      source: 'rule',
    };
  }

  // Step 2: Try AI classification
  if (process.env.OPENAI_API_KEY) {
    const aiResult = await classifyByAI(title, description, readme ?? null, code);

    // If AI has reasonable confidence, use it
    if (aiResult.confidence >= 0.6) {
      return {
        category: aiResult.category,
        confidence: aiResult.confidence,
        tags: [...new Set([...ruleResult.tags, ...aiResult.tags])],
        source: 'ai',
      };
    }

    // Merge results
    if (aiResult.confidence > ruleResult.confidence) {
      return {
        category: aiResult.category,
        confidence: aiResult.confidence,
        tags: [...new Set([...ruleResult.tags, ...aiResult.tags])],
        source: 'ai',
      };
    }
  }

  // Step 3: Fallback to OTHER with low confidence
  return {
    category: 'OTHER',
    confidence: 0.4,
    tags: ruleResult.tags,
    source: 'fallback',
  };
}