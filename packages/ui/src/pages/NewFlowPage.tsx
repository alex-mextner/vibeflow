import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLayout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { InlineEdit } from "@/components/ui/inline-edit";
import { configApi } from "@/api/config";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { HiOutlineCheck } from "react-icons/hi2";

export function NewFlowPage() {
  const navigate = useNavigate();
  const { setAppBarLeftContent, setAppBarRightContent } = useLayout();
  const [flowName, setFlowName] = useState("Untitled flow");
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    // Set app bar content with InlineEdit and Create button together on the left
    setAppBarLeftContent(
      <div className="flex items-center gap-3">
        <InlineEdit
          value={flowName}
          onChange={setFlowName}
          className="flow-title"
          placeholder="Untitled flow"
          autoFocus
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleCreate();
            }
          }}
        />
        <Button
          className="rounded-full"
          onClick={handleCreate}
          disabled={isCreating}
        >
          {isCreating ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <HiOutlineCheck className="w-4 h-4" />
          )}
          <span>Create</span>
        </Button>
      </div>
    );

    setAppBarRightContent(null);

    return () => {
      setAppBarLeftContent(null);
      setAppBarRightContent(null);
    };
  }, [flowName, isCreating, setAppBarLeftContent, setAppBarRightContent]);

  const handleCreate = async () => {
    if (isCreating) return;

    setIsCreating(true);
    try {
      const { id } = await configApi.createWorkflow(flowName);
      toast.success("Flow created");
      navigate(`/flows/${id}`, { replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create flow");
      setIsCreating(false);
    }
  };

  return (
    <div className="flex items-center justify-center h-full text-gray-500">
      <div className="text-center">
        <p className="text-lg mb-2">Enter a name for your new flow</p>
        <p className="text-sm">Press Enter or click Create to continue</p>
      </div>
    </div>
  );
}
