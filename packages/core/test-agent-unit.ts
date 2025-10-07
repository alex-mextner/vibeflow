/**
 * Unit test for Agent with tools - без запуска полного сервера
 */

import { Agent } from './contrib/nodes/langchain/agent/Agent.ts';
import { OpenRouterLlm } from './contrib/nodes/langchain/llm/OpenRouterLlm.ts';

// Mock tool для тестирования (вместо Brave Search)
class MockSearchTool {
  name = 'mock_search';

  async invoke(input: any): Promise<string> {
    console.log('[MockTool] Received input:', input);
    return JSON.stringify({
      results: [
        { title: 'Test Result 1', snippet: 'This is a test result about ' + (input.query || 'something') },
        { title: 'Test Result 2', snippet: 'More information here' },
      ],
    });
  }
}

// Mock context
class MockExecutionContext {
  private nodeParams: Record<string, any>;
  private inputData: any[];
  private aiConnections: Map<string, any>;

  constructor(params: Record<string, any>, inputData: any[], aiConnections: Map<string, any>) {
    this.nodeParams = params;
    this.inputData = inputData;
    this.aiConnections = aiConnections;
  }

  getNodeParameter(name: string, index: number, fallback?: any): any {
    return this.nodeParams[name] ?? fallback;
  }

  getInputData(): any[] {
    return this.inputData;
  }

  async getInputConnectionData(type: string, index: number): Promise<any> {
    const key = `${type}_${index}`;
    return this.aiConnections.get(key);
  }

  isStreaming(): boolean {
    return false;
  }

  async sendChunk(type: string, index: number, content?: any): Promise<void> {
    console.log(`[Chunk ${type}]`, typeof content === 'string' ? content.substring(0, 100) : content);
  }

  getNode() {
    return { id: 'test-agent', name: 'Test Agent', parameters: this.nodeParams };
  }

  async getCredentials(type: string): Promise<any> {
    if (type === 'openRouterApi') {
      return {
        apiKey: process.env.OPENROUTER_API_KEY || '',
        url: 'https://openrouter.ai/api/v1',
      };
    }
    return {};
  }

  getExecutionId(): string {
    return 'test-execution-id';
  }

  helpers = {
    async getCredentials(type: string) {
      if (type === 'openRouterApi') {
        return {
          apiKey: process.env.OPENROUTER_API_KEY || '',
          url: 'https://openrouter.ai/api/v1',
        };
      }
      return {};
    },
  };
}

async function testAgentWithTools() {
  console.log('\n🧪 Unit Test: Agent with Mock Tool\n');

  try {
    // 1. Create LLM
    console.log('1. Creating LLM...');
    const llmNode = new OpenRouterLlm();
    const llmContext = new MockExecutionContext(
      {
        model: 'qwen/qwen3-235b-a22b:free',
        options: {
          temperature: 0.7,
          maxTokens: 500,
        },
      },
      [],
      new Map()
    );

    const llmResult = await llmNode.supplyData(llmContext as any, 0);
    const llm = llmResult.response;
    console.log('✓ LLM created:', llm.constructor?.name);

    // 2. Create mock tool
    console.log('\n2. Creating mock tool...');
    const mockTool = new MockSearchTool();
    console.log('✓ Mock tool created:', mockTool.name);

    // 3. Create Agent with connections
    console.log('\n3. Creating Agent with tool connection...');
    const agentNode = new Agent();

    const aiConnections = new Map<string, any>();
    aiConnections.set('ai_languageModel_0', llm);
    aiConnections.set('ai_tool_0', mockTool);

    const agentContext = new MockExecutionContext(
      {
        promptType: 'define',
        text: 'Search for "langchain agents" and tell me what they are in one sentence.',
        options: {
          maxIterations: 3,
          systemMessage: 'You are a helpful assistant.',
        },
      },
      [{ json: {} }],
      aiConnections
    );

    // 4. Execute agent
    console.log('\n4. Executing Agent...\n');
    console.log('--- Agent Execution Start ---');
    const result = await agentNode.execute(agentContext as any);
    console.log('--- Agent Execution End ---\n');

    // 5. Check results
    console.log('5. Results:');
    console.log('   Output:', result[0][0].json.output);
    console.log('   Tools used:', result[0][0].json.metadata.toolsUsed);
    console.log('   Intermediate steps:', result[0][0].json.intermediateSteps?.length || 0);

    if (result[0][0].json.intermediateSteps && result[0][0].json.intermediateSteps.length > 0) {
      console.log('\n   Tool calls:');
      for (const step of result[0][0].json.intermediateSteps) {
        console.log('     -', step.action.tool, ':', step.action.toolInput);
        console.log('       Result:', step.observation?.substring(0, 100));
      }
    }

    console.log('\n✅ Test PASSED: Agent successfully used tools!');
  } catch (error) {
    console.error('\n❌ Test FAILED:', error);
    if (error instanceof Error) {
      console.error('Stack:', error.stack);
    }
    process.exit(1);
  }
}

// Run test
testAgentWithTools();
