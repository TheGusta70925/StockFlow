import { useState } from "react";
import {
  Briefcase,
  HardDrive,
  Keyboard,
  Monitor,
  Mouse,
  Package,
  Usb,
  Video
} from "lucide-react";
function renderIllustrationIcon(illustration, className) {
  switch (illustration) {
    case "keyboard":
      return <Keyboard className={className} strokeWidth={1.75} />;
    case "mouse":
      return <Mouse className={className} strokeWidth={1.75} />;
    case "hub":
      return <Usb className={className} strokeWidth={1.75} />;
    case "monitor":
      return <Monitor className={className} strokeWidth={1.75} />;
    case "webcam":
      return <Video className={className} strokeWidth={1.75} />;
    case "ssd":
      return <HardDrive className={className} strokeWidth={1.75} />;
    case "bag":
      return <Briefcase className={className} strokeWidth={1.75} />;
    default:
      return <Package className={className} strokeWidth={1.75} />;
  }
}
function ProductThumb({ name, imageUrl, illustration, size = "sm" }) {
  const [imgError, setImgError] = useState(false);
  const dim = size === "md" ? "w-11 h-11" : "w-10 h-10";
  const iconDim = size === "md" ? "w-5 h-5" : "w-5 h-5";
  if (imageUrl && !imgError) {
    return <img
      src={imageUrl}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${dim} rounded-md object-cover border border-outline-variant bg-surface-low shrink-0`}
    />;
  }
  return <div
    aria-label={name}
    className={`${dim} rounded-md border border-outline-variant bg-gradient-to-br from-surface-low to-surface-high text-on-surface-variant flex items-center justify-center shrink-0`}
  >
      {renderIllustrationIcon(illustration, iconDim)}
    </div>;
}
export {
  ProductThumb
};
