import { computed, signal } from "@preact/signals-react";

export interface Flow {
  id: string;
  name: string;
  active: boolean;
}

// Signals
export const flows = signal<Flow[]>([
  { id: "1", name: "My flow 1", active: true },
  { id: "2", name: "Flow 2", active: true },
  { id: "3", name: "Some shit", active: true },
  { id: "4", name: "My flow 32", active: false },
  { id: "5", name: "Flow 22", active: false },
  { id: "6", name: "Other shit", active: false },
]);

// Computed signals
export const activeFlows = computed(() => flows.value.filter((f) => f.active));

export const inactiveFlows = computed(() =>
  flows.value.filter((f) => !f.active)
);

export const flowsCount = computed(() => flows.value.length);

export const lastFlows = computed(() => flows.value.slice(-3));

// Actions
export const toggleFlowActive = (id: string, active: boolean) => {
  flows.value = flows.value.map((flow) =>
    flow.id === id ? { ...flow, active } : flow
  );
};

export const getFlowById = (id: string) => {
  return flows.value.find((flow) => flow.id === id);
};

export const addFlow = (flow: Flow) => {
  flows.value = [...flows.value, flow];
};

export const updateFlow = (id: string, updates: Partial<Flow>) => {
  flows.value = flows.value.map((flow) =>
    flow.id === id ? { ...flow, ...updates } : flow
  );
};

export const deleteFlow = (id: string) => {
  flows.value = flows.value.filter((flow) => flow.id !== id);
};
