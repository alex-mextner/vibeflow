import { CharacterTextSplitter } from '@langchain/textsplitters';
import { Node } from '../../base/index.ts';
import type {
  INodeTypeDescription,
  ISupplyDataFunctions,
  SupplyData,
} from '../../../../src/types/index.ts';

/**
 * Character Text Splitter Node
 * Splits text into chunks by characters with configurable overlap
 */
export class TextSplitterCharacterTextSplitter extends Node {
  description: INodeTypeDescription = {
    displayName: 'Character Text Splitter',
    name: '@n8n/n8n-nodes-langchain.textSplitterCharacterTextSplitter',
    icon: 'fa:grip-lines-vertical',
    iconColor: 'black',
    group: ['transform'],
    version: [1],
    description: 'Split text into chunks by characters',
    defaults: {
      name: 'Character Text Splitter',
    },
    inputs: [],
    outputs: ['ai_textSplitter'],
    properties: [
      {
        displayName: 'Separator',
        name: 'separator',
        type: 'string',
        default: '',
        description: 'Character(s) to use as separator',
      },
      {
        displayName: 'Chunk Size',
        name: 'chunkSize',
        type: 'number',
        default: 1000,
        description: 'Maximum number of characters per chunk',
      },
      {
        displayName: 'Chunk Overlap',
        name: 'chunkOverlap',
        type: 'number',
        default: 0,
        description: 'Number of characters shared between consecutive chunks',
      },
    ],
  };

  async supplyData(context: ISupplyDataFunctions, itemIndex: number): Promise<SupplyData> {
    const separator = context.getNodeParameter('separator', itemIndex, '') as string;
    const chunkSize = context.getNodeParameter('chunkSize', itemIndex, 1000) as number;
    const chunkOverlap = context.getNodeParameter('chunkOverlap', itemIndex, 0) as number;

    const splitter = new CharacterTextSplitter({
      separator,
      chunkSize,
      chunkOverlap,
      keepSeparator: false,
    });

    return {
      response: splitter,
    };
  }
}
