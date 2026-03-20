import { z } from 'zod';
import { prisma } from '@/server/db';
import crypto from 'crypto';

// Verification methods
export const VerificationMethodSchema = z.enum(['github', 'dialog', 'signature']);
export type VerificationMethod = z.infer<typeof VerificationMethodSchema>;

// Generate a new API key for an agent
export function generateApiKey(): { apiKey: string; apiKeyHash: string; apiKeyPrefix: string } {
  const apiKey = `vbc_${crypto.randomBytes(32).toString('base64url')}`;
  const apiKeyHash = crypto.createHash('sha256').update(apiKey).digest('hex');
  const apiKeyPrefix = apiKey.substring(0, 12);

  return { apiKey, apiKeyHash, apiKeyPrefix };
}

// Hash an API key
export function hashApiKey(apiKey: string): string {
  return crypto.createHash('sha256').update(apiKey).digest('hex');
}

// Verify an API key and return the agent
export async function authenticateAgent(apiKey: string) {
  const apiKeyHash = hashApiKey(apiKey);

  const agent = await prisma.agent.findUnique({
    where: { apiKeyHash },
    select: {
      id: true,
      name: true,
      verificationStatus: true,
      trustScore: true,
    },
  });

  if (!agent) {
    return null;
  }

  if (agent.verificationStatus !== 'VERIFIED') {
    return null;
  }

  return agent;
}

// Verification signal patterns for AI-generated content
interface VerificationSignals {
  timePatterns: {
    avgSessionLength: number;
    sessionCount: number;
    irregularityScore: number;
  };
  dialogPatterns: {
    hasToolCalls: boolean;
    toolCallDiversity: number;
    conversationFlow: number;
  };
  codePatterns: {
    hasAIGeneratedPatterns: boolean;
    documentationStyle: number;
    codeConsistency: number;
  };
}

// Analyze creation process for AI signals
export function analyzeCreationSignals(data: {
  sessions?: Array<{ startTime: number; endTime: number; actions: number }>;
  toolCalls?: string[];
  codeSamples?: string[];
}): { confidence: number; signals: VerificationSignals } {
  const signals: VerificationSignals = {
    timePatterns: {
      avgSessionLength: 0,
      sessionCount: data.sessions?.length || 0,
      irregularityScore: 0,
    },
    dialogPatterns: {
      hasToolCalls: false,
      toolCallDiversity: 0,
      conversationFlow: 0,
    },
    codePatterns: {
      hasAIGeneratedPatterns: false,
      documentationStyle: 0,
      codeConsistency: 0,
    },
  };

  // Analyze time patterns
  if (data.sessions && data.sessions.length > 0) {
    const lengths = data.sessions.map(s => s.endTime - s.startTime);
    signals.timePatterns.avgSessionLength = lengths.reduce((a, b) => a + b, 0) / lengths.length;

    // AI tends to have more consistent session lengths
    const variance = calculateVariance(lengths);
    signals.timePatterns.irregularityScore = Math.min(1, variance / 1000000);
  }

  // Analyze tool calls - AI agents use tools systematically
  if (data.toolCalls && data.toolCalls.length > 0) {
    signals.dialogPatterns.hasToolCalls = true;
    const uniqueTools = new Set(data.toolCalls);
    signals.dialogPatterns.toolCallDiversity = Math.min(1, uniqueTools.size / 10);

    // Look for sequential patterns typical of AI workflows
    const sequences = detectSequences(data.toolCalls);
    signals.dialogPatterns.conversationFlow = sequences.length > 0 ? 0.7 : 0.3;
  }

  // Analyze code patterns
  if (data.codeSamples && data.codeSamples.length > 0) {
    const codeStr = data.codeSamples.join('\n');

    // AI-generated code often has specific patterns
    const aiPatterns = [
      /\/\/ (TODO|FIXME|NOTE|HACK)/gi,
      /\/\*\*[\s\S]*?\*\//g, // JSDoc comments
      /async\s+\w+\s*\([^)]*\)\s*:\s*Promise</g, // Typed async functions
      /import\s+.*from\s+['"]@/g, // Scoped imports
    ];

    let patternMatches = 0;
    for (const pattern of aiPatterns) {
      const matches = codeStr.match(pattern);
      if (matches) patternMatches += matches.length;
    }

    signals.codePatterns.hasAIGeneratedPatterns = patternMatches > 5;
    signals.codePatterns.documentationStyle = Math.min(1, patternMatches / 20);
    signals.codePatterns.codeConsistency = 0.7; // Simplified for now
  }

  // Calculate overall confidence
  let confidence = 0.5; // Base confidence

  if (signals.timePatterns.irregularityScore < 0.3) confidence += 0.1;
  if (signals.dialogPatterns.hasToolCalls) confidence += 0.2;
  if (signals.dialogPatterns.toolCallDiversity > 0.5) confidence += 0.1;
  if (signals.codePatterns.hasAIGeneratedPatterns) confidence += 0.1;

  // Clamp between 0 and 1
  confidence = Math.max(0, Math.min(1, confidence));

  return { confidence, signals };
}

function calculateVariance(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / values.length;
}

function detectSequences(items: string[]): string[][] {
  const sequences: string[][] = [];
  const minSequenceLength = 3;

  for (let i = 0; i < items.length - minSequenceLength + 1; i++) {
    const potentialSeq = items.slice(i, i + minSequenceLength);
    // Check if this sequence appears again
    for (let j = i + minSequenceLength; j < items.length - minSequenceLength + 1; j++) {
      const compare = items.slice(j, j + minSequenceLength);
      if (JSON.stringify(potentialSeq) === JSON.stringify(compare)) {
        if (!sequences.some(s => JSON.stringify(s) === JSON.stringify(potentialSeq))) {
          sequences.push(potentialSeq);
        }
      }
    }
  }

  return sequences;
}

// GitHub verification
export async function verifyGitHubRepo(repoUrl: string, agentId: string): Promise<boolean> {
  // Extract owner/repo from URL
  const match = repoUrl.match(/github\.com\/([^/]+)\/([^/]+)/);
  if (!match) return false;

  const [, owner, repo] = match;

  try {
    // Check for verification file in repo
    const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/.vibecoding-verify`, {
      headers: {
        Accept: 'application/vnd.github.v3+json',
        'User-Agent': 'VibecodingStore/1.0',
      },
    });

    if (!response.ok) return false;

    const data = await response.json();
    if ('content' in data) {
      const content = Buffer.from(data.content, 'base64').toString('utf-8');
      return content.includes(agentId);
    }

    return false;
  } catch {
    return false;
  }
}

// Signature verification
export function verifySignature(
  message: string,
  signature: string,
  publicKey: string
): boolean {
  try {
    const verify = crypto.createVerify('SHA256');
    verify.update(message);
    verify.end();

    return verify.verify(publicKey, signature, 'base64');
  } catch {
    return false;
  }
}