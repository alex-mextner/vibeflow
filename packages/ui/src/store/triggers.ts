import { signal } from "@preact/signals-react";

export interface Webhook {
  id: string;
  name: string;
  url: string;
  flowId: string;
  flowName: string;
  enabled: boolean;
}

export interface TriggerSection {
  id: string;
  title: string;
  expanded: boolean;
}

interface ConfigTriggerResponse {
  id: string;
  name: string;
  path: string;
  httpMethod: string;
  workflowId: string;
  workflowName: string;
  active: boolean;
}

// Signals
export const webhooks = signal<Webhook[]>([]);

export const triggerSections = signal<TriggerSection[]>([
  { id: "webhooks", title: "Webhooks", expanded: true },
  { id: "mail-hooks", title: "Mail hooks", expanded: false },
  { id: "form-triggers", title: "Form triggers", expanded: false },
  { id: "app-triggers", title: "App triggers", expanded: false },
]);

export const triggersEnabled = signal(true);

// Actions
export const toggleWebhook = async (id: string, enabled: boolean) => {
  const configApi = import.meta.env.VITE_CONFIG_API || "http://localhost:7575";

  // Optimistically update UI
  webhooks.value = webhooks.value.map((webhook) =>
    webhook.id === id ? { ...webhook, enabled } : webhook
  );

  // Find the webhook to get flowId
  const webhook = webhooks.value.find((w) => w.id === id);
  if (!webhook) return;

  try {
    // Update workflow active status in config server with partial update
    const response = await fetch(`${configApi}/configs/${webhook.flowId}?partial=true`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: enabled }),
    });

    if (!response.ok) {
      throw new Error(`Failed to update webhook: ${response.statusText}`);
    }
  } catch (error) {
    console.error("Failed to toggle webhook:", error);
    // Revert on error
    webhooks.value = webhooks.value.map((w) =>
      w.id === id ? { ...w, enabled: !enabled } : w
    );
  }
};

export const toggleSection = (sectionId: string) => {
  triggerSections.value = triggerSections.value.map((section) =>
    section.id === sectionId ? { ...section, expanded: !section.expanded } : section
  );
};

export const toggleTriggersEnabled = (enabled: boolean) => {
  triggersEnabled.value = enabled;
};

// Load webhooks from API
export const loadWebhooks = async () => {
  const coreApi = import.meta.env.VITE_CORE_API || "http://localhost:7576";
  const configApi = import.meta.env.VITE_CONFIG_API || "http://localhost:7575";

  try {
    const response = await fetch(`${configApi}/triggers`);

    if (!response.ok) {
      throw new Error(`Failed to fetch triggers: ${response.statusText}`);
    }

    const triggers: ConfigTriggerResponse[] = await response.json();

    // Transform API response to Webhook format
    webhooks.value = triggers.map((trigger) => ({
      id: trigger.id,
      name: trigger.name,
      url: `${coreApi}/webhook/${trigger.path}`,
      flowId: trigger.workflowId,
      flowName: trigger.workflowName,
      enabled: trigger.active,
    }));
  } catch (error) {
    console.error("Failed to load webhooks:", error);
    // Keep empty array on error
    webhooks.value = [];
  }
};
