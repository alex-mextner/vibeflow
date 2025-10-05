/**
 * Markdown Node - convert between Markdown and HTML
 */

import { Node } from '../base/index.ts';
import type {
  INodeTypeDescription,
  IExecuteFunctions,
  INodeExecutionData,
} from '../../../src/types/index.ts';

export class Markdown extends Node {
  description: INodeTypeDescription = {
    displayName: 'Markdown',
    name: 'n8n-nodes-base.markdown',
    icon: 'fa:markdown',
    iconColor: 'dark',
    group: ['transform'],
    version: [1],
    description: 'Convert between Markdown and HTML',
    defaults: {
      name: 'Markdown',
    },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        default: 'markdownToHtml',
        required: true,
        options: [
          {
            name: 'Markdown to HTML',
            value: 'markdownToHtml',
            description: 'Convert Markdown text to HTML',
          },
          {
            name: 'HTML to Markdown',
            value: 'htmlToMarkdown',
            description: 'Convert HTML to Markdown text',
          },
        ],
      },
      {
        displayName: 'Input Field',
        name: 'inputField',
        type: 'string',
        default: 'text',
        required: true,
        description: 'Name of the field containing the input text',
      },
      {
        displayName: 'Output Field',
        name: 'outputField',
        type: 'string',
        default: 'html',
        displayOptions: {
          show: {
            operation: ['markdownToHtml'],
          },
        },
        description: 'Name of the field to put the HTML output',
      },
      {
        displayName: 'Output Field',
        name: 'outputField',
        type: 'string',
        default: 'markdown',
        displayOptions: {
          show: {
            operation: ['htmlToMarkdown'],
          },
        },
        description: 'Name of the field to put the Markdown output',
      },
      {
        displayName: 'Options',
        name: 'options',
        type: 'collection',
        default: {},
        options: [
          {
            name: 'GitHub Flavored Markdown',
            value: 'githubFlavored',
            type: 'boolean',
            default: true,
            description: 'Use GitHub Flavored Markdown (GFM) extensions',
          },
          {
            name: 'Include Source',
            value: 'includeSource',
            type: 'boolean',
            default: false,
            description: 'Include the original source field in output',
          },
        ],
      },
    ],
  };

  async execute(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = context.getInputData();
    const returnData: INodeExecutionData[] = [];

    for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
      try {
        const operation = context.getNodeParameter('operation', itemIndex) as string;
        const inputField = context.getNodeParameter('inputField', itemIndex) as string;
        const outputField = context.getNodeParameter('outputField', itemIndex) as string;
        const options = context.getNodeParameter('options', itemIndex, {}) as any;

        const item = items[itemIndex]!;
        const inputText = item.json[inputField] as string;

        if (typeof inputText !== 'string') {
          throw new Error(`Field "${inputField}" must contain a string value`);
        }

        let outputText: string;

        if (operation === 'markdownToHtml') {
          // Simple Markdown to HTML conversion
          outputText = this.markdownToHtml(inputText, options.githubFlavored !== false);
        } else {
          // Simple HTML to Markdown conversion
          outputText = this.htmlToMarkdown(inputText);
        }

        const outputJson: any = options.includeSource
          ? { ...item.json }
          : {};

        outputJson[outputField] = outputText;

        returnData.push({
          json: outputJson,
          pairedItem: { item: itemIndex },
        });
      } catch (error) {
        if (context.continueOnFail()) {
          returnData.push({
            json: { error: (error as Error).message },
            pairedItem: { item: itemIndex },
          });
        } else {
          throw error;
        }
      }
    }

    return [returnData];
  }

  /**
   * Simple Markdown to HTML converter
   */
  private markdownToHtml(markdown: string, gfm: boolean = true): string {
    let html = markdown;

    // Headers
    html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
    html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
    html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

    // Bold
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/__(.+?)__/g, '<strong>$1</strong>');

    // Italic
    html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
    html = html.replace(/_(.+?)_/g, '<em>$1</em>');

    // Links
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

    // Images
    html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" />');

    // Code blocks
    html = html.replace(/```(\w+)?\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>');

    // Inline code
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

    // Lists
    html = html.replace(/^\* (.+)$/gim, '<li>$1</li>');
    html = html.replace(/^- (.+)$/gim, '<li>$1</li>');

    // Line breaks
    html = html.replace(/\n\n/g, '</p><p>');
    html = html.replace(/\n/g, '<br>');

    // Wrap in paragraphs
    if (!html.startsWith('<')) {
      html = '<p>' + html + '</p>';
    }

    // GFM extensions
    if (gfm) {
      // Strikethrough
      html = html.replace(/~~(.+?)~~/g, '<del>$1</del>');

      // Task lists
      html = html.replace(/\[ \]/g, '<input type="checkbox" disabled>');
      html = html.replace(/\[x\]/gi, '<input type="checkbox" checked disabled>');
    }

    return html;
  }

  /**
   * Simple HTML to Markdown converter
   */
  private htmlToMarkdown(html: string): string {
    let markdown = html;

    // Headers
    markdown = markdown.replace(/<h1>(.*?)<\/h1>/gi, '# $1\n');
    markdown = markdown.replace(/<h2>(.*?)<\/h2>/gi, '## $1\n');
    markdown = markdown.replace(/<h3>(.*?)<\/h3>/gi, '### $1\n');

    // Bold
    markdown = markdown.replace(/<strong>(.*?)<\/strong>/gi, '**$1**');
    markdown = markdown.replace(/<b>(.*?)<\/b>/gi, '**$1**');

    // Italic
    markdown = markdown.replace(/<em>(.*?)<\/em>/gi, '*$1*');
    markdown = markdown.replace(/<i>(.*?)<\/i>/gi, '*$1*');

    // Links
    markdown = markdown.replace(/<a\s+href="([^"]+)"[^>]*>(.*?)<\/a>/gi, '[$2]($1)');

    // Images
    markdown = markdown.replace(/<img\s+src="([^"]+)"(?:\s+alt="([^"]*)")?[^>]*>/gi, '![$2]($1)');

    // Code blocks
    markdown = markdown.replace(/<pre><code>([\s\S]*?)<\/code><\/pre>/gi, '```\n$1\n```');

    // Inline code
    markdown = markdown.replace(/<code>(.*?)<\/code>/gi, '`$1`');

    // Lists
    markdown = markdown.replace(/<li>(.*?)<\/li>/gi, '* $1\n');

    // Paragraphs and breaks
    markdown = markdown.replace(/<\/p><p>/gi, '\n\n');
    markdown = markdown.replace(/<p>/gi, '');
    markdown = markdown.replace(/<\/p>/gi, '\n');
    markdown = markdown.replace(/<br\s*\/?>/gi, '\n');

    // Strikethrough
    markdown = markdown.replace(/<del>(.*?)<\/del>/gi, '~~$1~~');

    // Clean up extra whitespace
    markdown = markdown.replace(/\n\n\n+/g, '\n\n');
    markdown = markdown.trim();

    return markdown;
  }
}
