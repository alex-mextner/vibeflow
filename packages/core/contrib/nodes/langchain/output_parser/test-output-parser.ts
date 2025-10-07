/**
 * Test OutputParserStructured with real parameters
 */

import { OutputParserStructured } from './OutputParserStructured.ts';
import type { ISupplyDataFunctions } from '../../../../src/types/index.ts';

// Mock context
class MockSupplyDataContext implements Partial<ISupplyDataFunctions> {
  constructor(private parameters: Record<string, any>) {}

  getNodeParameter(parameterName: string, itemIndex: number, fallbackValue?: any): any {
    return this.parameters[parameterName] ?? fallbackValue;
  }
}

async function testFromJson() {
  console.log('\n🧪 Test 1: Generate schema from JSON example\n');

  const node = new OutputParserStructured();
  const context = new MockSupplyDataContext({
    schemaType: 'fromJson',
    jsonSchemaExample: JSON.stringify({
      state: 'California',
      cities: ['Los Angeles', 'San Francisco'],
      population: 39500000,
      data: {
        gdp: 3.6,
        area: 423970,
      },
    }),
  });

  const result = await node.supplyData(context as ISupplyDataFunctions, 0);
  console.log('✓ Parser created:', result.response);

  // Test parsing
  const testData = `{
    "state": "Texas",
    "cities": ["Houston", "Austin", "Dallas"],
    "population": 29000000,
    "data": {
      "gdp": 2.4,
      "area": 695662
    }
  }`;

  try {
    const parsed = await result.response.parse(testData);
    console.log('✓ Parsed data:', JSON.stringify(parsed, null, 2));
  } catch (error) {
    console.error('✗ Parse error:', error);
  }
}

async function testFromManualSchema() {
  console.log('\n🧪 Test 2: Use manual JSON Schema\n');

  const node = new OutputParserStructured();
  const context = new MockSupplyDataContext({
    schemaType: 'manual',
    inputSchema: JSON.stringify({
      type: 'object',
      properties: {
        title: { type: 'string' },
        author: { type: 'string' },
        year: { type: 'number' },
        tags: {
          type: 'array',
          items: { type: 'string' },
        },
      },
      required: ['title', 'author'],
    }),
  });

  const result = await node.supplyData(context as ISupplyDataFunctions, 0);
  console.log('✓ Parser created:', result.response);

  // Test parsing
  const testData = `{
    "title": "The Great Gatsby",
    "author": "F. Scott Fitzgerald",
    "year": 1925,
    "tags": ["classic", "american", "fiction"]
  }`;

  try {
    const parsed = await result.response.parse(testData);
    console.log('✓ Parsed data:', JSON.stringify(parsed, null, 2));
  } catch (error) {
    console.error('✗ Parse error:', error);
  }
}

async function testComplexExample() {
  console.log('\n🧪 Test 3: Complex nested structure (like proofpro-database-pipeline.json)\n');

  const node = new OutputParserStructured();
  const context = new MockSupplyDataContext({
    schemaType: 'fromJson',
    jsonSchemaExample: JSON.stringify({
      type: 'json',
      structure: {
        verified_sources: [
          {
            url: 'https://example.com',
            title: 'Example Title',
            author: 'John Doe',
            credibility_score: 85,
            key_claims: [
              {
                claim: 'Example claim',
                confidence: 90,
                supporting_sources: ['source1', 'source2'],
              },
            ],
          },
        ],
        confidence_metrics: {
          overall_confidence: 76,
          high_confidence_sources: 12,
        },
        effectiveness_score: 0.44,
      },
    }),
  });

  const result = await node.supplyData(context as ISupplyDataFunctions, 0);
  console.log('✓ Parser created for complex structure');

  // Test with similar data
  const testData = `{
    "type": "json",
    "structure": {
      "verified_sources": [
        {
          "url": "https://test.com",
          "title": "Test Article",
          "author": "Jane Smith",
          "credibility_score": 92,
          "key_claims": [
            {
              "claim": "Test claim here",
              "confidence": 88,
              "supporting_sources": ["src1", "src2", "src3"]
            }
          ]
        }
      ],
      "confidence_metrics": {
        "overall_confidence": 82,
        "high_confidence_sources": 15
      },
      "effectiveness_score": 0.55
    }
  }`;

  try {
    const parsed = await result.response.parse(testData);
    console.log('✓ Complex data parsed successfully');
    console.log('  - Type:', parsed.type);
    console.log('  - Sources count:', parsed.structure.verified_sources.length);
    console.log('  - Overall confidence:', parsed.structure.confidence_metrics.overall_confidence);
  } catch (error) {
    console.error('✗ Parse error:', error);
  }
}

// Run tests
async function runTests() {
  console.log('═══════════════════════════════════════════════');
  console.log('  OutputParserStructured Tests');
  console.log('═══════════════════════════════════════════════');

  try {
    await testFromJson();
    await testFromManualSchema();
    await testComplexExample();

    console.log('\n═══════════════════════════════════════════════');
    console.log('✓ All tests completed');
    console.log('═══════════════════════════════════════════════\n');
  } catch (error) {
    console.error('\n✗ Test suite failed:', error);
    process.exit(1);
  }
}

runTests();
