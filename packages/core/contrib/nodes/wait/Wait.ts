/**
 * Wait Node - adapted from n8n
 * Supports webhook mode for pausing workflow execution
 */

import type {
  IExecuteFunctions,
  INodeExecutionData,
  INodeTypeDescription,
  IWebhookFunctions,
  IWebhookResponseData,
} from "../../../src/types/index.ts";
import { WAIT_INDEFINITELY } from "../../../src/types/index.ts";
import { WebhookNode } from "../base/index.ts";

export class Wait extends WebhookNode {
  description: INodeTypeDescription = {
    displayName: "Wait",
    name: "n8n-nodes-base.wait",
    icon: "fa:pause-circle",
    iconColor: "crimson",
    group: ["organization"],
    version: [1, 1.1],
    description: "Wait before continue with execution",
    defaults: {
      name: "Wait",
      color: "#804050",
    },
    inputs: ["main"],
    outputs: ["main"],
    webhooks: [
      {
        name: "default",
        httpMethod: "POST",
        responseMode: "onReceived",
        path: '={{$parameter["options"]["webhookSuffix"] || ""}}',
        restartWebhook: true,
      },
    ],
    properties: [
      {
        displayName: "Resume",
        name: "resume",
        type: "options",
        options: [
          {
            name: "After Time Interval",
            value: "timeInterval",
            description: "Waits for a certain amount of time",
          },
          {
            name: "At Specified Time",
            value: "specificTime",
            description: "Waits until a specific date and time to continue",
          },
          {
            name: "On Webhook Call",
            value: "webhook",
            description: "Waits for a webhook call before continuing",
          },
        ],
        default: "timeInterval",
        description:
          "Determines the waiting mode to use before the workflow continues",
      },
      // Webhook mode options
      {
        displayName: "HTTP Method",
        name: "httpMethod",
        type: "options",
        displayOptions: {
          show: {
            resume: ["webhook"],
          },
        },
        options: [
          { name: "DELETE", value: "DELETE" },
          { name: "GET", value: "GET" },
          { name: "HEAD", value: "HEAD" },
          { name: "PATCH", value: "PATCH" },
          { name: "POST", value: "POST" },
          { name: "PUT", value: "PUT" },
        ],
        default: "POST",
        description: "The HTTP method of the Webhook call",
      },
      {
        displayName: "Options",
        name: "options",
        type: "collection",
        default: {},
        displayOptions: {
          show: {
            resume: ["webhook"],
          },
        },
        options: [
          {
            displayName: "Webhook Suffix",
            name: "webhookSuffix",
            type: "string",
            default: "",
            description: "This suffix path will be appended to the restart URL",
          },
        ],
      },
      // Time interval options
      {
        displayName: "Wait Amount",
        name: "amount",
        type: "number",
        displayOptions: {
          show: {
            resume: ["timeInterval"],
          },
        },
        default: 5,
        description: "The time to wait",
      },
      {
        displayName: "Wait Unit",
        name: "unit",
        type: "options",
        displayOptions: {
          show: {
            resume: ["timeInterval"],
          },
        },
        options: [
          { name: "Seconds", value: "seconds" },
          { name: "Minutes", value: "minutes" },
          { name: "Hours", value: "hours" },
          { name: "Days", value: "days" },
        ],
        default: "seconds",
        description: "The time unit of the Wait Amount value",
      },
      // Specific time options
      {
        displayName: "Date and Time",
        name: "dateTime",
        type: "dateTime",
        displayOptions: {
          show: {
            resume: ["specificTime"],
          },
        },
        default: "",
        description: "The date and time to wait for before continuing",
      },
    ],
  };

  override async webhook(
    context: IWebhookFunctions
  ): Promise<IWebhookResponseData> {
    return await super.webhook(context);
  }

  override async execute(
    context: IExecuteFunctions
  ): Promise<INodeExecutionData[][]> {
    const resume = context.getNodeParameter("resume", 0) as string;

    if (resume === "webhook") {
      // Put execution to wait indefinitely (until webhook is called)
      await context.putExecutionToWait(WAIT_INDEFINITELY);

      // Return input data as-is
      return [context.getInputData()];
    }

    // Time-based waiting
    let waitTill: Date;

    if (resume === "timeInterval") {
      const unit = context.getNodeParameter("unit", 0) as string;
      let waitAmount = context.getNodeParameter("amount", 0) as number;

      // Convert to milliseconds
      if (unit === "minutes") {
        waitAmount *= 60;
      } else if (unit === "hours") {
        waitAmount *= 60 * 60;
      } else if (unit === "days") {
        waitAmount *= 60 * 60 * 24;
      }

      waitAmount *= 1000;
      waitTill = new Date(Date.now() + waitAmount);
    } else {
      // specificTime
      const dateTimeStr = context.getNodeParameter("dateTime", 0) as string;
      waitTill = new Date(dateTimeStr);

      if (Number.isNaN(waitTill.getTime())) {
        throw new Error("Invalid date/time specified");
      }
    }

    const waitValue = Math.max(waitTill.getTime() - Date.now(), 0);

    if (waitValue < 65000) {
      // Short wait - use setTimeout
      await new Promise((resolve) => setTimeout(resolve, waitValue));
      return [context.getInputData()];
    }

    // Long wait - put execution to wait
    await context.putExecutionToWait(waitTill);
    return [context.getInputData()];
  }
}
