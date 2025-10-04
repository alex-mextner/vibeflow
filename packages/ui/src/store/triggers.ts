import { signal } from "@preact/signals-react";

export interface Webhook {
  id: string;
  name: string;
  url: string;
  flowName: string;
  enabled: boolean;
}

export interface TriggerSection {
  id: string;
  title: string;
  expanded: boolean;
}

// Signals
export const webhooks = signal<Webhook[]>([
  {
    id: "1",
    name: "Webhook 1",
    url: "https://hook.vibeflow.com/ssgq/1",
    flowName: "Untitled flow",
    enabled: true,
  },
  {
    id: "2",
    name: "My regular webhook 2",
    url: "https://hook.vibeflow.com/gqjx/2",
    flowName: "My flow 1",
    enabled: true,
  },
  {
    id: "3",
    name: "Trigger Webhook",
    url: "https://hook.vibeflow.com/dser/3",
    flowName: "Business processes Flow",
    enabled: true,
  },
]);

export const triggerSections = signal<TriggerSection[]>([
  { id: "webhooks", title: "Webhooks", expanded: true },
  { id: "mail-hooks", title: "Mail hooks", expanded: false },
  { id: "form-triggers", title: "Form triggers", expanded: false },
  { id: "app-triggers", title: "App triggers", expanded: false },
]);

export const triggersEnabled = signal(true);

// Actions
export const toggleWebhook = (id: string, enabled: boolean) => {
  webhooks.value = webhooks.value.map((webhook) =>
    webhook.id === id ? { ...webhook, enabled } : webhook
  );
};

export const toggleSection = (sectionId: string) => {
  triggerSections.value = triggerSections.value.map((section) =>
    section.id === sectionId ? { ...section, expanded: !section.expanded } : section
  );
};

export const toggleTriggersEnabled = (enabled: boolean) => {
  triggersEnabled.value = enabled;
};
