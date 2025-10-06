import { useEffect, useState } from "react";
import { useLayout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSecrets, useCreateSecret, useDeleteSecret, type Secret } from "@/store/secrets";
import { toast } from "sonner";
import { HiOutlineTrash, HiOutlinePlus } from "react-icons/hi2";

const PREDEFINED_KEYS = [
  { key: "TELEGRAM_BOT_TOKEN", label: "Telegram Bot Token" },
  { key: "OPENROUTER_API_KEY", label: "OpenRouter API Key" },
  { key: "HUGGINGFACE_API_KEY", label: "Hugging Face API Key" },
  { key: "BRAVE_SEARCH_API_KEY", label: "Brave Search API Key" },
];

interface SecretInputProps {
  secretKey: string;
  label: string;
  existing: Secret | undefined;
  onCreate: (key: string, value: string) => void;
  onDelete: (key: string) => void;
  isDeleting: boolean;
  isCreating: boolean;
}

function SecretInput({ secretKey, label, existing, onCreate, onDelete, isDeleting, isCreating }: SecretInputProps) {
  const [value, setValue] = useState("");

  return (
    <div className="flex items-center gap-4 w-full">
      <div
        style={{
          width: "200px",
          fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
          fontSize: "17px",
          fontWeight: 400,
          lineHeight: "22px",
          letterSpacing: "-0.43px",
          color: "var(--text-primary)",
        }}
      >
        {label}
      </div>
      {existing ? (
        <>
          <div
            style={{
              flex: 1,
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "17px",
              fontWeight: 400,
              lineHeight: "22px",
              letterSpacing: "-0.43px",
              color: "var(--text-secondary)",
            }}
          >
            {existing.maskedValue}
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDelete(secretKey)}
            disabled={isDeleting}
          >
            <HiOutlineTrash className="w-4 h-4" />
          </Button>
        </>
      ) : (
        <>
          <Input
            type="password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Enter secret value"
            className="flex-1"
          />
          <Button
            onClick={() => {
              onCreate(secretKey, value);
              setValue("");
            }}
            disabled={isCreating || !value.trim()}
          >
            <HiOutlinePlus className="w-4 h-4" />
            <span>Add</span>
          </Button>
        </>
      )}
    </div>
  );
}

export function SecretsPage() {
  const { setAppBarLeftContent, setAppBarRightContent } = useLayout();
  const { data: secrets = [], isLoading, error } = useSecrets();
  const createSecret = useCreateSecret();
  const deleteSecret = useDeleteSecret();

  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("");
  const [showCustomForm, setShowCustomForm] = useState(false);

  useEffect(() => {
    setAppBarLeftContent(
      <div className="flex items-center gap-4">
        <h1
          style={{
            fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            fontSize: "22px",
            fontWeight: 400,
            lineHeight: "28px",
            letterSpacing: "-0.26px",
            color: "var(--text-primary)",
          }}
        >
          Secrets
        </h1>
      </div>
    );

    return () => {
      setAppBarLeftContent(null);
      setAppBarRightContent(null);
    };
  }, [setAppBarLeftContent, setAppBarRightContent]);

  const handleCreate = async (key: string, value: string) => {
    if (!key.trim() || !value.trim()) {
      toast.error("Key and value are required");
      return;
    }

    try {
      await createSecret.mutateAsync({ key, value });
      toast.success("Secret created");
      setNewKey("");
      setNewValue("");
      setShowCustomForm(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create secret");
    }
  };

  const handleDelete = async (key: string) => {
    try {
      await deleteSecret.mutateAsync(key);
      toast.success("Secret deleted");
    } catch (error) {
      toast.error("Failed to delete secret");
    }
  };

  if (isLoading) {
    return <div className="p-4">Loading secrets...</div>;
  }

  if (error) {
    return <div className="p-4 text-red-500">Error loading secrets: {error.message}</div>;
  }

  return (
    <>
      <div
        className="flex flex-col items-start gap-6"
        style={{
          position: "absolute",
          left: "226px",
          top: "90px",
          width: "766px",
        }}
      >
        {/* Predefined Secrets */}
        <div className="w-full">
          <h2
            className="mb-6"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "20px",
              fontWeight: 400,
              lineHeight: "25px",
              letterSpacing: "-0.45px",
              color: "var(--text-primary)",
            }}
          >
            Common Secrets
          </h2>
          <div className="flex flex-col items-start gap-4 w-full">
            {PREDEFINED_KEYS.map(({ key, label }) => (
              <SecretInput
                key={key}
                secretKey={key}
                label={label}
                existing={secrets.find((s) => s.key === key)}
                onCreate={handleCreate}
                onDelete={handleDelete}
                isDeleting={deleteSecret.isPending}
                isCreating={createSecret.isPending}
              />
            ))}
          </div>
        </div>

        {/* Custom Secrets */}
        <div className="w-full">
          <h2
            className="mb-6"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "20px",
              fontWeight: 400,
              lineHeight: "25px",
              letterSpacing: "-0.45px",
              color: "var(--text-primary)",
            }}
          >
            Custom Secrets
          </h2>

          {/* Existing custom secrets */}
          <div className="flex flex-col items-start gap-4 w-full mb-4">
            {secrets
              .filter((s) => !PREDEFINED_KEYS.some((p) => p.key === s.key))
              .map((secret) => (
                <div key={secret.key} className="flex items-center gap-4 w-full">
                  <div
                    style={{
                      width: "200px",
                      fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                      fontSize: "17px",
                      fontWeight: 400,
                      lineHeight: "22px",
                      letterSpacing: "-0.43px",
                      color: "var(--text-primary)",
                    }}
                  >
                    {secret.key}
                  </div>
                  <div
                    style={{
                      flex: 1,
                      fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                      fontSize: "17px",
                      fontWeight: 400,
                      lineHeight: "22px",
                      letterSpacing: "-0.43px",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {secret.maskedValue}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDelete(secret.key)}
                    disabled={deleteSecret.isPending}
                  >
                    <HiOutlineTrash className="w-4 h-4" />
                  </Button>
                </div>
              ))}
          </div>

          {/* Add custom secret form */}
          {!showCustomForm ? (
            <Button onClick={() => setShowCustomForm(true)} variant="outline">
              <HiOutlinePlus className="w-4 h-4" />
              <span>Add Custom Secret</span>
            </Button>
          ) : (
            <div className="flex items-center gap-4 w-full">
              <Input
                value={newKey}
                onChange={(e) => setNewKey(e.target.value.toUpperCase())}
                placeholder="SECRET_KEY_NAME"
                className="w-[200px]"
              />
              <Input
                type="password"
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                placeholder="secret value"
                className="flex-1"
              />
              <Button
                onClick={() => handleCreate(newKey, newValue)}
                disabled={createSecret.isPending || !newKey.trim() || !newValue.trim()}
              >
                Add
              </Button>
              <Button variant="ghost" onClick={() => setShowCustomForm(false)}>
                Cancel
              </Button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
