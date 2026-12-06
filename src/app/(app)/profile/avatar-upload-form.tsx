"use client";

import {
  type ChangeEvent,
  type FormEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import Image from "next/image";
import { ImageUp } from "lucide-react";
import { useRouter } from "next/navigation";

import { MemberAvatar } from "@/components/members/member-avatar";
import { Button } from "@/components/ui/button";

type Props = {
  userId: string;
  displayName: string;
  hasAvatar: boolean;
  version: string;
};

const MAX_BYTES = 2 * 1024 * 1024;

const allowedTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export function AvatarUploadForm({
  userId,
  displayName,
  hasAvatar,
  version,
}: Props) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);

  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<string | null>(null);

  // Release the local preview URL when it is replaced or the form unmounts.
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function checkFile(file: File | undefined) {
    if (!file) return "Please select an image.";
    if (!allowedTypes.has(file.type)) return "Choose a JPEG, PNG or WebP image.";
    if (file.size === 0 || file.size > MAX_BYTES) return "Image must be smaller than 2 MB.";
    return null;
  }

  function handleChoose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setSuccess(false);
    const problem = file ? checkFile(file) : null;
    setMessage(problem ?? "");
    setFileName(file?.name ?? "");
    setPreview(file && !problem ? URL.createObjectURL(file) : null);
  }

  async function handleUpload(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (uploading) return;

    setMessage("");
    setSuccess(false);

    const file = fileInput.current?.files?.[0];

    const problem = checkFile(file);
    if (problem || !file) {
      setMessage(problem ?? "Please select an image.");
      return;
    }

    setUploading(true);

    try {
      const data = new FormData();
      data.append("file", file);

      const response = await fetch("/api/avatar", {
        method: "POST",
        body: data,
        credentials: "same-origin",
        cache: "no-store",
      });

      const result = await response.json() as {
        success?: boolean;
        error?: string;
      };

      if (!response.ok || !result.success) {
        setMessage(
          result.error ?? "Avatar upload failed.",
        );
        return;
      }

      if (fileInput.current) {
        fileInput.current.value = "";
      }
      setFileName("");
      setPreview(null);

      setSuccess(true);
      setMessage("Profile picture updated successfully.");

      router.refresh();
    } catch {
      setMessage(
        "Unable to upload the image. Please try again.",
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <section className="mb-8 space-y-5 border-b pb-8">
      <div className="flex items-center gap-4">
        {preview ? (
          <Image
            src={preview}
            alt="Preview of the selected picture"
            width={96}
            height={96}
            unoptimized
            className="size-24 shrink-0 rounded-full border object-cover"
          />
        ) : (
          <MemberAvatar
            userId={userId}
            displayName={displayName}
            hasAvatar={hasAvatar}
            version={version}
            size="lg"
          />
        )}

        <div>
          <h3 className="font-semibold">
            Profile picture
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Your photo will be visible to active
            ESITH IMS Network members.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleUpload}
        className="space-y-4"
      >
        <div className="space-y-2">
          {/* The native file control is visually replaced by a button-styled label;
              the input stays focusable and keeps its accessible name from that label. */}
          <div className="ims-file-picker">
            <input
              ref={fileInput}
              id="avatar-file"
              name="file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploading}
              required
              onChange={handleChoose}
              className="ims-file-input"
            />
            <label htmlFor="avatar-file" className="ims-outline-button">
              <ImageUp size={16} aria-hidden="true" />
              {fileName ? "Choose another photo" : "Choose photo…"}
            </label>
            <span className="ims-file-name">
              {fileName || "No photo selected"}
            </span>
          </div>

          <p className="text-xs text-muted-foreground">
            JPEG, PNG or WebP. Maximum 2 MB.
            Images are resized automatically.
          </p>
        </div>

        {message ? (
          <p
            role="status"
            aria-live="polite"
            className={
              success
                ? "text-sm text-primary"
                : "text-sm text-destructive"
            }
          >
            {message}
          </p>
        ) : null}

        <Button
          type="submit"
          disabled={uploading || !fileName}
        >
          {uploading
            ? "Uploading..."
            : hasAvatar
              ? "Replace picture"
              : "Upload picture"}
        </Button>
      </form>
    </section>
  );
}
