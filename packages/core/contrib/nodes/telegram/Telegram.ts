/**
 * Telegram Node - send messages to Telegram
 */

import type {
  IExecuteFunctions,
  INodeExecutionData,
  INodeTypeDescription,
} from "../../../src/types/index.ts";
import { Node } from "../base/index.ts";

export class Telegram extends Node {
  description: INodeTypeDescription = {
    displayName: "Telegram",
    name: "n8n-nodes-base.telegram",
    icon: "file:telegram.svg",
    iconColor: "blue",
    group: ["output"],
    version: [1, 1.1, 1.2],
    description: "Send messages and interact with Telegram",
    defaults: {
      name: "Telegram",
    },
    inputs: ["main"],
    outputs: ["main"],
    credentials: [
      {
        name: "telegramApi",
        required: true,
      },
    ],
    properties: [
      {
        displayName: "Resource",
        name: "resource",
        type: "options",
        default: "message",
        required: true,
        options: [
          {
            name: "Message",
            value: "message",
          },
          {
            name: "Chat",
            value: "chat",
          },
          {
            name: "File",
            value: "file",
          },
        ],
      },
      {
        displayName: "Operation",
        name: "operation",
        type: "options",
        displayOptions: {
          show: {
            resource: ["message"],
          },
        },
        default: "sendMessage",
        options: [
          {
            name: "Send Text",
            value: "sendMessage",
            description: "Send a text message",
          },
          {
            name: "Send Photo",
            value: "sendPhoto",
            description: "Send a photo",
          },
          {
            name: "Edit Message",
            value: "editMessage",
            description: "Edit a message",
          },
          {
            name: "Delete Message",
            value: "deleteMessage",
            description: "Delete a message",
          },
        ],
      },
      {
        displayName: "Chat ID",
        name: "chatId",
        type: "string",
        default: "",
        required: true,
        description: "Unique identifier for the target chat or username",
      },
      {
        displayName: "Text",
        name: "text",
        type: "string",
        default: "",
        displayOptions: {
          show: {
            operation: ["sendMessage", "editMessage"],
          },
        },
        description: "Text of the message to send",
      },
      {
        displayName: "Additional Fields",
        name: "additionalFields",
        type: "collection",
        default: {},
        options: [
          {
            name: "Parse Mode",
            value: "parseMode",
            type: "options",
            default: "Markdown",
            description: "How to parse the message text",
            options: [
              {
                name: "Markdown",
                value: "Markdown",
              },
              {
                name: "HTML",
                value: "HTML",
              },
            ],
          },
          {
            name: "Disable Notification",
            value: "disableNotification",
            type: "boolean",
            default: false,
            description: "Sends the message silently",
          },
          {
            name: "Reply To Message ID",
            value: "replyToMessageId",
            type: "number",
            default: 0,
            description:
              "If the message is a reply, ID of the original message",
          },
        ],
      },
    ],
  };

  override async execute(
    context: IExecuteFunctions
  ): Promise<INodeExecutionData[][]> {
    const items = context.getInputData();
    const returnData: INodeExecutionData[] = [];

    for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
      try {
        const resource = context.getNodeParameter(
          "resource",
          itemIndex,
          "message"
        ) as string;
        const operation = context.getNodeParameter(
          "operation",
          itemIndex,
          "sendMessage"
        ) as string;
        const chatId = context.getNodeParameter("chatId", itemIndex) as string;
        const text = context.getNodeParameter("text", itemIndex) as string;

        let responseData: any;

        if (resource === "message") {
          if (operation === "sendMessage") {
            const additionalFields = context.getNodeParameter(
              "additionalFields",
              itemIndex,
              {}
            ) as any;

            // Build request body
            const body: any = {
              chat_id: chatId,
              text: text,
            };

            if (additionalFields.parseMode) {
              body.parse_mode = additionalFields.parseMode;
            }
            if (additionalFields.disableNotification) {
              body.disable_notification = additionalFields.disableNotification;
            }
            if (additionalFields.replyToMessageId) {
              body.reply_to_message_id = additionalFields.replyToMessageId;
            }

            // Make API request
            if (!context.helpers.httpRequest) {
              throw new Error('HTTP request helper is not available');
            }

            const credentials = await context.helpers.getCredentials?.('telegramApi');
            if (!credentials?.botToken) {
              throw new Error('Telegram bot token is required');
            }

            const botToken = credentials.botToken as string;

            responseData = await context.helpers.httpRequest({
              method: 'POST',
              url: `https://api.telegram.org/bot${botToken}/sendMessage`,
              body,
              json: true,
            });
          }
        }

        returnData.push({
          json: responseData || {},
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
}
