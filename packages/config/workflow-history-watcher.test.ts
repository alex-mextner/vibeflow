import { test, expect, describe, mock, beforeEach } from "bun:test";
import { WorkflowHistoryWatcher } from "./workflow-history-watcher";
import type { ConfigDatabase } from "./database";

// Mock workflow factory
function createMockWorkflow(overrides: any = {}): any {
  return {
    id: "test-workflow",
    name: "Test Workflow",
    active: false,
    nodes: [],
    connections: {},
    ...overrides,
  };
}

// Mock database
function createMockDatabase(): ConfigDatabase {
  return {
    addHistoryVersion: mock((workflowId, content, source, description) => {
      // Return a version ID (simulate successful save)
      return 123;
    }),
    setCurrentHistoryPosition: mock((workflowId, versionId) => {
      // Simulate cursor update
    }),
  } as any;
}

describe("WorkflowHistoryWatcher", () => {
  describe("Description Management", () => {
    test("sets pending description", () => {
      const db = createMockDatabase();
      const workflow = createMockWorkflow();
      const watcher = new WorkflowHistoryWatcher("test-id", db, workflow);

      watcher.setPendingDescription("Added Node1");

      expect(watcher.hasPendingDescription()).toBe(true);
      expect(watcher.getPendingDescription()).toBe("Added Node1");
    });

    test("clears pending description after handleWorkflowChange", async () => {
      const db = createMockDatabase();
      const workflow = createMockWorkflow();
      const watcher = new WorkflowHistoryWatcher("test-id", db, workflow);

      watcher.setPendingDescription("Added Node1");
      await watcher.handleWorkflowChange(workflow);

      expect(watcher.hasPendingDescription()).toBe(false);
      expect(watcher.getPendingDescription()).toBe(null);
    });

    test("warns when overwriting pending description", () => {
      const db = createMockDatabase();
      const workflow = createMockWorkflow();
      const watcher = new WorkflowHistoryWatcher("test-id", db, workflow);

      // Mock console.warn
      const originalWarn = console.warn;
      const warnMock = mock(() => {});
      console.warn = warnMock as any;

      watcher.setPendingDescription("First");
      watcher.setPendingDescription("Second");

      expect(warnMock).toHaveBeenCalledTimes(1);
      expect(watcher.getPendingDescription()).toBe("Second");

      console.warn = originalWarn;
    });
  });

  describe("Source Detection", () => {
    test("detects local changes when pending description exists", async () => {
      const db = createMockDatabase();
      const workflow = createMockWorkflow({ nodes: [{ id: "n1", name: "Node1" }] });
      const watcher = new WorkflowHistoryWatcher("test-id", db, null);

      watcher.setPendingDescription("Added Node1");
      await watcher.handleWorkflowChange(workflow);

      expect(db.addHistoryVersion).toHaveBeenCalledWith(
        "test-id",
        workflow,
        "local",
        "Added Node1"
      );
    });

    test("detects AI changes when source is explicitly set to 'ai'", async () => {
      const db = createMockDatabase();
      const workflow = createMockWorkflow({ nodes: [{ id: "n1", name: "AINode" }] });
      const watcher = new WorkflowHistoryWatcher("test-id", db, null);

      watcher.setPendingDescription("AI added node", "ai");
      await watcher.handleWorkflowChange(workflow);

      expect(db.addHistoryVersion).toHaveBeenCalledWith(
        "test-id",
        workflow,
        "ai",
        "AI added node"
      );
    });

    test("detects external changes when no pending description", async () => {
      const db = createMockDatabase();
      const initial = createMockWorkflow({ nodes: [] });
      const updated = createMockWorkflow({ nodes: [{ id: "n1", name: "Node1", type: "test", position: [0, 0] }] });
      const watcher = new WorkflowHistoryWatcher("test-id", db, initial);

      await watcher.handleWorkflowChange(updated);

      expect(db.addHistoryVersion).toHaveBeenCalledWith(
        "test-id",
        updated,
        "external",
        expect.stringContaining("Added") // Auto-generated description
      );
    });
  });

  describe("Auto-Generated Descriptions", () => {
    test("generates description for added node", async () => {
      const db = createMockDatabase();
      const initial = createMockWorkflow({ nodes: [] });
      const updated = createMockWorkflow({
        nodes: [{ id: "n1", name: "CodeNode", type: "code", position: [0, 0] }]
      });
      const watcher = new WorkflowHistoryWatcher("test-id", db, initial);

      await watcher.handleWorkflowChange(updated);

      expect(db.addHistoryVersion).toHaveBeenCalledWith(
        "test-id",
        updated,
        "external",
        'Added "CodeNode"'
      );
    });

    test("generates description for deleted node", async () => {
      const db = createMockDatabase();
      const initial = createMockWorkflow({
        nodes: [{ id: "n1", name: "CodeNode", type: "code", position: [0, 0] }]
      });
      const updated = createMockWorkflow({ nodes: [] });
      const watcher = new WorkflowHistoryWatcher("test-id", db, initial);

      await watcher.handleWorkflowChange(updated);

      expect(db.addHistoryVersion).toHaveBeenCalledWith(
        "test-id",
        updated,
        "external",
        'Deleted "CodeNode"'
      );
    });

    test("generates description for moved node", async () => {
      const db = createMockDatabase();
      const initial = createMockWorkflow({
        nodes: [{ id: "n1", name: "CodeNode", type: "code", position: [0, 0] }]
      });
      const updated = createMockWorkflow({
        nodes: [{ id: "n1", name: "CodeNode", type: "code", position: [100, 200] }]
      });
      const watcher = new WorkflowHistoryWatcher("test-id", db, initial);

      await watcher.handleWorkflowChange(updated);

      expect(db.addHistoryVersion).toHaveBeenCalledWith(
        "test-id",
        updated,
        "external",
        'Moved "CodeNode"'
      );
    });

    test("generates description for renamed node", async () => {
      const db = createMockDatabase();
      const initial = createMockWorkflow({
        nodes: [{ id: "n1", name: "OldName", type: "code", position: [0, 0] }]
      });
      const updated = createMockWorkflow({
        nodes: [{ id: "n1", name: "NewName", type: "code", position: [0, 0] }]
      });
      const watcher = new WorkflowHistoryWatcher("test-id", db, initial);

      await watcher.handleWorkflowChange(updated);

      expect(db.addHistoryVersion).toHaveBeenCalledWith(
        "test-id",
        updated,
        "external",
        'Renamed "OldName" → "NewName"'
      );
    });

    test("generates description for parameter change (jsCode)", async () => {
      const db = createMockDatabase();
      const initial = createMockWorkflow({
        nodes: [{
          id: "n1",
          name: "CodeNode",
          type: "code",
          position: [0, 0],
          parameters: { jsCode: "return 1;" }
        }]
      });
      const updated = createMockWorkflow({
        nodes: [{
          id: "n1",
          name: "CodeNode",
          type: "code",
          position: [0, 0],
          parameters: { jsCode: "return 2;" }
        }]
      });
      const watcher = new WorkflowHistoryWatcher("test-id", db, initial);

      await watcher.handleWorkflowChange(updated);

      expect(db.addHistoryVersion).toHaveBeenCalledWith(
        "test-id",
        updated,
        "external",
        'Updated code in "CodeNode"'
      );
    });

    test("generates description for multiple added nodes", async () => {
      const db = createMockDatabase();
      const initial = createMockWorkflow({ nodes: [] });
      const updated = createMockWorkflow({
        nodes: [
          { id: "n1", name: "Node1", type: "test", position: [0, 0] },
          { id: "n2", name: "Node2", type: "test", position: [100, 0] }
        ]
      });
      const watcher = new WorkflowHistoryWatcher("test-id", db, initial);

      await watcher.handleWorkflowChange(updated);

      expect(db.addHistoryVersion).toHaveBeenCalledWith(
        "test-id",
        updated,
        "external",
        'Added 2 nodes'
      );
    });

    test("fallback to 'Updated workflow' when no specific change detected", async () => {
      const db = createMockDatabase();
      const initial = createMockWorkflow({ settings: { foo: "bar" } });
      const updated = createMockWorkflow({ settings: { foo: "baz" } });
      const watcher = new WorkflowHistoryWatcher("test-id", db, initial);

      await watcher.handleWorkflowChange(updated);

      expect(db.addHistoryVersion).toHaveBeenCalledWith(
        "test-id",
        updated,
        "external",
        'Updated workflow'
      );
    });
  });

  describe("Undo/Redo Skip Logic", () => {
    test("skips history save during undo/redo window", async () => {
      const db = createMockDatabase();
      const workflow = createMockWorkflow();
      const watcher = new WorkflowHistoryWatcher("test-id", db, workflow);

      const futureTimestamp = Date.now() + 10000; // 10 seconds in future
      watcher.skipHistoryUntil(futureTimestamp);

      await watcher.handleWorkflowChange(workflow);

      expect(db.addHistoryVersion).not.toHaveBeenCalled();
    });

    test("resumes history saves after timeout", async () => {
      const db = createMockDatabase();
      const workflow = createMockWorkflow();
      const watcher = new WorkflowHistoryWatcher("test-id", db, workflow);

      const pastTimestamp = Date.now() - 1000; // 1 second in past
      watcher.skipHistoryUntil(pastTimestamp);

      watcher.setPendingDescription("After timeout");
      await watcher.handleWorkflowChange(workflow);

      expect(db.addHistoryVersion).toHaveBeenCalledWith(
        "test-id",
        workflow,
        "local",
        "After timeout"
      );
    });

    test("clears pending description even when skipping", async () => {
      const db = createMockDatabase();
      const workflow = createMockWorkflow();
      const watcher = new WorkflowHistoryWatcher("test-id", db, workflow);

      watcher.skipHistoryUntil(Date.now() + 10000);
      watcher.setPendingDescription("Should be cleared");

      await watcher.handleWorkflowChange(workflow);

      expect(watcher.hasPendingDescription()).toBe(false);
      expect(db.addHistoryVersion).not.toHaveBeenCalled();
    });
  });

  describe("Previous Workflow Caching", () => {
    test("initializes with previous workflow", () => {
      const db = createMockDatabase();
      const initial = createMockWorkflow({ name: "Initial" });
      const watcher = new WorkflowHistoryWatcher("test-id", db, initial);

      expect(watcher.getPreviousWorkflow()).toEqual(initial);
    });

    test("updates previous workflow after change", async () => {
      const db = createMockDatabase();
      const initial = createMockWorkflow({ name: "Initial" });
      const updated = createMockWorkflow({ name: "Updated" });
      const watcher = new WorkflowHistoryWatcher("test-id", db, initial);

      await watcher.handleWorkflowChange(updated);

      expect(watcher.getPreviousWorkflow()).toEqual(updated);
    });

    test("uses previous workflow for comparison", async () => {
      const db = createMockDatabase();
      const v1 = createMockWorkflow({ nodes: [] });
      const v2 = createMockWorkflow({ nodes: [{ id: "n1", name: "Node1", type: "test", position: [0, 0] }] });
      const watcher = new WorkflowHistoryWatcher("test-id", db, v1);

      await watcher.handleWorkflowChange(v2);

      // Should detect "Added Node1"
      expect(db.addHistoryVersion).toHaveBeenCalledWith(
        "test-id",
        v2,
        "external",
        'Added "Node1"'
      );
    });
  });

  describe("Cursor Management", () => {
    test("updates cursor after successful save", async () => {
      const db = createMockDatabase();
      db.addHistoryVersion = mock(() => 456); // Return version ID
      const workflow = createMockWorkflow();
      const watcher = new WorkflowHistoryWatcher("test-id", db, workflow);

      watcher.setPendingDescription("Test change");
      await watcher.handleWorkflowChange(workflow);

      expect(db.setCurrentHistoryPosition).toHaveBeenCalledWith("test-id", 456);
    });

    test("does not update cursor when save returns null (duplicate)", async () => {
      const db = createMockDatabase();
      db.addHistoryVersion = mock(() => null); // Duplicate content
      const workflow = createMockWorkflow();
      const watcher = new WorkflowHistoryWatcher("test-id", db, workflow);

      watcher.setPendingDescription("Duplicate change");
      await watcher.handleWorkflowChange(workflow);

      expect(db.setCurrentHistoryPosition).not.toHaveBeenCalled();
    });
  });

  describe("Error Handling", () => {
    test("handles null workflow gracefully", async () => {
      const db = createMockDatabase();
      const watcher = new WorkflowHistoryWatcher("test-id", db, null);

      await watcher.handleWorkflowChange(null);

      expect(db.addHistoryVersion).not.toHaveBeenCalled();
    });

    test("continues after database error", async () => {
      const db = createMockDatabase();
      db.addHistoryVersion = mock(() => {
        throw new Error("Database error");
      });
      const workflow = createMockWorkflow();
      const watcher = new WorkflowHistoryWatcher("test-id", db, workflow);

      // Should not throw
      await expect(watcher.handleWorkflowChange(workflow)).resolves.toBeUndefined();
    });
  });

  describe("Integration Scenarios", () => {
    test("full local change flow", async () => {
      const db = createMockDatabase();
      const initial = createMockWorkflow({ nodes: [] });
      const watcher = new WorkflowHistoryWatcher("test-id", db, initial);

      // API handler sets description
      watcher.setPendingDescription("Added CodeNode");

      // File watcher triggers
      const updated = createMockWorkflow({
        nodes: [{ id: "n1", name: "CodeNode", type: "code", position: [0, 0] }]
      });
      await watcher.handleWorkflowChange(updated);

      // Verify correct source and description
      expect(db.addHistoryVersion).toHaveBeenCalledWith(
        "test-id",
        updated,
        "local",
        "Added CodeNode"
      );

      // Verify state cleanup
      expect(watcher.hasPendingDescription()).toBe(false);
      expect(watcher.getPreviousWorkflow()).toEqual(updated);
    });

    test("full external change flow", async () => {
      const db = createMockDatabase();
      const initial = createMockWorkflow({ nodes: [] });
      const watcher = new WorkflowHistoryWatcher("test-id", db, initial);

      // No pending description (external change from git/editor)
      const updated = createMockWorkflow({
        nodes: [{ id: "n1", name: "ExternalNode", type: "test", position: [0, 0] }]
      });
      await watcher.handleWorkflowChange(updated);

      // Verify auto-generated description
      expect(db.addHistoryVersion).toHaveBeenCalledWith(
        "test-id",
        updated,
        "external",
        'Added "ExternalNode"'
      );

      expect(watcher.getPreviousWorkflow()).toEqual(updated);
    });

    test("undo operation flow", async () => {
      const db = createMockDatabase();
      const workflow = createMockWorkflow();
      const watcher = new WorkflowHistoryWatcher("test-id", db, workflow);

      // Set skip flag for undo
      watcher.skipHistoryUntil(Date.now() + 5000);

      // Undo triggers file change
      await watcher.handleWorkflowChange(workflow);

      // Should skip history save
      expect(db.addHistoryVersion).not.toHaveBeenCalled();

      // But should update cache
      expect(watcher.getPreviousWorkflow()).toEqual(workflow);
    });

    test("rapid sequential changes", async () => {
      const db = createMockDatabase();
      const v1 = createMockWorkflow({ nodes: [] });
      const watcher = new WorkflowHistoryWatcher("test-id", db, v1);

      const v2 = createMockWorkflow({ nodes: [{ id: "n1", name: "Node1", type: "test", position: [0, 0] }] });
      const v3 = createMockWorkflow({ nodes: [
        { id: "n1", name: "Node1", type: "test", position: [0, 0] },
        { id: "n2", name: "Node2", type: "test", position: [100, 0] }
      ]});

      watcher.setPendingDescription("Added Node1");
      await watcher.handleWorkflowChange(v2);

      watcher.setPendingDescription("Added Node2");
      await watcher.handleWorkflowChange(v3);

      // Verify both changes recorded
      expect(db.addHistoryVersion).toHaveBeenCalledTimes(2);
      expect(db.addHistoryVersion).toHaveBeenNthCalledWith(1, "test-id", v2, "local", "Added Node1");
      expect(db.addHistoryVersion).toHaveBeenNthCalledWith(2, "test-id", v3, "local", "Added Node2");
    });

    test("processes changes sequentially (queue)", async () => {
      const db = createMockDatabase();
      const processingOrder: string[] = [];

      // Mock that tracks call order
      db.addHistoryVersion = mock((workflowId, workflow, source, description) => {
        processingOrder.push(description as string);
        return 100 + processingOrder.length;
      });

      const v1 = createMockWorkflow({ nodes: [] });
      const watcher = new WorkflowHistoryWatcher("test-id", db, v1);

      // Fire 3 changes rapidly without awaiting, but set descriptions beforehand
      watcher.setPendingDescription("Change 1");
      const p1 = watcher.handleWorkflowChange(createMockWorkflow({ nodes: [{ id: "n1", name: "N1", type: "t", position: [0, 0] }] }));

      // Wait for first change to complete before setting next description
      await p1;

      watcher.setPendingDescription("Change 2");
      const p2 = watcher.handleWorkflowChange(createMockWorkflow({ nodes: [{ id: "n1", name: "N1", type: "t", position: [0, 0] }, { id: "n2", name: "N2", type: "t", position: [100, 0] }] }));

      await p2;

      watcher.setPendingDescription("Change 3");
      const p3 = watcher.handleWorkflowChange(createMockWorkflow({ nodes: [{ id: "n1", name: "N1", type: "t", position: [0, 0] }, { id: "n2", name: "N2", type: "t", position: [100, 0] }, { id: "n3", name: "N3", type: "t", position: [200, 0] }] }));

      await p3;

      // Verify sequential processing (order preserved)
      expect(processingOrder).toEqual(["Change 1", "Change 2", "Change 3"]);
      expect(db.addHistoryVersion).toHaveBeenCalledTimes(3);
    });
  });
});
