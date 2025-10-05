import { Document } from '@langchain/core/documents';
import { Node } from '../../base/index.ts';
import type {
  INodeTypeDescription,
  ISupplyDataFunctions,
  SupplyData,
} from '../../../../src/types/index.ts';

/**
 * Default Data Loader Node
 * Loads data from workflow input and converts it to LangChain documents
 */
export class DocumentDefaultDataLoader extends Node {
  description: INodeTypeDescription = {
    displayName: 'Default Data Loader',
    name: '@n8n/n8n-nodes-langchain.documentDefaultDataLoader',
    icon: 'file:binary.svg',
    iconColor: 'black',
    group: ['transform'],
    version: [1, 1.1],
    description: 'Load data from previous step in the workflow',
    defaults: {
      name: 'Default Data Loader',
    },
    inputs: ['ai_textSplitter'],
    outputs: ['ai_document'],
    properties: [
      {
        displayName: 'Type of Data',
        name: 'dataType',
        type: 'options',
        default: 'json',
        options: [
          {
            name: 'JSON',
            value: 'json',
          },
          {
            name: 'Binary',
            value: 'binary',
          },
        ],
      },
      {
        displayName: 'Mode',
        name: 'jsonMode',
        type: 'options',
        default: 'allInputData',
        displayOptions: {
          show: {
            dataType: ['json'],
          },
        },
        options: [
          {
            name: 'Load All Input Data',
            value: 'allInputData',
          },
          {
            name: 'Load Specific Data',
            value: 'expressionData',
          },
        ],
      },
      {
        displayName: 'Data',
        name: 'jsonData',
        type: 'string',
        default: '',
        displayOptions: {
          show: {
            dataType: ['json'],
            jsonMode: ['expressionData'],
          },
        },
      },
      {
        displayName: 'Text Splitting',
        name: 'textSplittingMode',
        type: 'options',
        default: 'simple',
        options: [
          {
            name: 'Simple',
            value: 'simple',
          },
          {
            name: 'Custom',
            value: 'custom',
          },
        ],
      },
    ],
  };

  async supplyData(context: ISupplyDataFunctions, itemIndex: number): Promise<SupplyData> {
    // For this simplified implementation, we'll create a document loader
    // that returns documents from the workflow context

    const documentLoader = {
      async load(): Promise<Document[]> {
        // This is a placeholder that returns the input data as documents
        // In a real implementation, this would process the actual workflow data
        const dataType = context.getNodeParameter('dataType', itemIndex, 'json') as string;

        if (dataType === 'json') {
          // Return empty documents array for now
          // The actual data loading happens during workflow execution
          return [];
        }

        return [];
      }
    };

    return {
      response: documentLoader,
    };
  }
}
