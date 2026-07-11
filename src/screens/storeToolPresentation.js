import { ITEM_DEFINITIONS } from "../core/inventory.js";
import { DEFAULT_SLOT_COUNT, DEFAULT_STACK_SIZE } from "../core/tools.js";

export function getToolActionLabel(state, tool) {
  if (state === "current") {
    return tool.category === "pickaxe" ? "Equipped" : "Installed";
  }
  if (state === "owned") {
    return "Owned";
  }
  if (state === "locked") {
    return "Locked";
  }
  if (state === "poor") {
    return `Need ${tool.price}€`;
  }
  return "Buy Upgrade";
}

export function getToolVisual(tool) {
  if (tool.category === "bag-root") {
    return {
      text: "TP",
      background: "linear-gradient(180deg, #7b6242, #4a3828)",
      glow: "0 0 18px rgba(190, 144, 92, 0.28)",
      material: "Pockets",
    };
  }

  if (tool.category === "capacity-root") {
    return {
      text: "8x",
      background: "linear-gradient(180deg, #5b7389, #243448)",
      glow: "0 0 18px rgba(136, 185, 216, 0.28)",
      material: "Small",
    };
  }

  if (tool.category === "time-root") {
    return {
      text: "TM",
      background: "linear-gradient(180deg, #6e6f78, #353741)",
      glow: "0 0 18px rgba(182, 188, 216, 0.22)",
      material: "Time",
    };
  }

  if (tool.category === "platform-root" || tool.category === "platform") {
    return {
      text: `${tool.platformCapacity ?? 1}x`.slice(0, 3),
      background: "linear-gradient(180deg, #6f6345, #2f2518)",
      glow: "0 0 18px rgba(241, 208, 77, 0.24)",
      material: "Rigging",
    };
  }

  if (tool.category === "time") {
    return {
      text: `${tool.durationSeconds}s`,
      background: "linear-gradient(180deg, #6e6f78, #353741)",
      glow: "0 0 18px rgba(182, 188, 216, 0.22)",
      material: "Clock",
    };
  }

  if (tool.branchId === "bomb-capacity") {
    return {
      text: `${tool.bombCapacity ?? 1}x`,
      background: "linear-gradient(180deg, #78423d, #2c1518)",
      glow: "0 0 18px rgba(255, 145, 108, 0.26)",
      material: "Explosive Rack",
    };
  }

  if (tool.category === "bomb") {
    const iconColumns = tool.iconFrameColumns ?? 4;
    const iconRows = tool.iconFrameRows ?? 4;
    const iconFrame = tool.iconFrame ?? 0;
    const iconRow = tool.iconRow ?? Math.max(0, Math.min(iconRows - 1, tool.bombSpriteRow ?? 0));
    const imagePositionX = iconColumns <= 1 ? 0 : (iconFrame / (iconColumns - 1)) * 100;
    const imagePositionY = iconRows <= 1 ? 0 : (iconRow / (iconRows - 1)) * 100;
    return {
      text: "",
      background: "linear-gradient(180deg, #78423d, #2c1518)",
      glow: "0 0 18px rgba(255, 145, 108, 0.26)",
      material: "Explosive",
      image: tool.iconSrc ?? "./assets/sprites/bomb-spritesheet.png",
      imageSize: `${iconColumns * 100}% ${iconRows * 100}%`,
      imagePosition: `${imagePositionX}% ${imagePositionY}%`,
    };
  }

  if (tool.category === "hands") {
    return {
      text: "H",
      background: "linear-gradient(180deg, #7f624c, #5f4637)",
      glow: "0 0 18px rgba(184, 133, 97, 0.28)",
      material: "Root",
    };
  }

  if (tool.id === "wood-pick") {
    return {
      text: "W",
      background: "linear-gradient(180deg, #9a6d42, #6f482d)",
      glow: "0 0 18px rgba(186, 122, 70, 0.22)",
      material: "Wood",
    };
  }

  if (tool.category === "bag") {
    return {
      text: "BG",
      background: "linear-gradient(180deg, #7c5736, #4c311f)",
      glow: "0 0 18px rgba(180, 121, 70, 0.24)",
      material: "Bag",
    };
  }

  if (tool.category === "capacity") {
    return {
      text: `${tool.stackSize}x`.slice(0, 3),
      background: "linear-gradient(180deg, #5b7389, #243448)",
      glow: "0 0 18px rgba(136, 185, 216, 0.28)",
      material: "Capacity",
    };
  }

  const item = tool.materialItemId ? ITEM_DEFINITIONS[tool.materialItemId] : null;
  return {
    text: item?.shortLabel ?? tool.label.slice(0, 1),
    background: `linear-gradient(180deg, ${item?.color ?? "#6f7a89"}, #1b2432)`,
    glow: `0 0 18px ${item?.glow ?? "rgba(136, 185, 216, 0.24)"}`,
    material: item?.label ?? tool.branchLabel,
  };
}

export function getToolStatsHtml(tool) {
  const visual = getToolVisual(tool);

  if (tool.category === "pickaxe" || tool.category === "hands") {
    return `
      <div>Branch: ${tool.branchLabel}</div>
      <div>Material: ${visual.material}</div>
      <div>Cost: ${tool.price}€</div>
      <div>Mining Power: ${tool.miningPower}</div>
      <div>${tool.oneSwingBlockLabel ? `One-swing: ${tool.oneSwingBlockLabel}` : "No one-swing bonus yet"}</div>
    `;
  }

  if (tool.category === "bag" || tool.category === "bag-root") {
    return `
      <div>Branch: ${tool.branchLabel}</div>
      <div>Cost: ${tool.price}€</div>
      <div>Total Slots: ${tool.slotCount ?? DEFAULT_SLOT_COUNT}</div>
      <div>${tool.isRoot ? "Starting carry space" : "Bag Gain: +8 slots"}</div>
    `;
  }

  if (tool.category === "capacity" || tool.category === "capacity-root") {
    return `
      <div>Branch: ${tool.branchLabel}</div>
      <div>Cost: ${tool.price}€</div>
      <div>Stack Size: ${tool.stackSize ?? DEFAULT_STACK_SIZE} per slot</div>
      <div>${tool.isRoot ? "Starting slot size" : "Effect: 2x every slot"}</div>
    `;
  }

  if (tool.category === "time-root") {
    return `
      <div>Branch: ${tool.branchLabel}</div>
      <div>Status: Base branch ready</div>
      <div>Shift Length: ${tool.durationSeconds ?? 60}s</div>
    `;
  }

  if (tool.category === "time") {
    return `
      <div>Branch: ${tool.branchLabel}</div>
      <div>Cost: ${tool.price}€</div>
      <div>Shift Length: ${tool.durationSeconds}s</div>
      <div>Effect: Longer mining shift</div>
    `;
  }

  if (tool.category === "platform-root" || tool.category === "platform") {
    return `
      <div>Branch: ${tool.branchLabel}</div>
      <div>Cost: ${tool.price}€</div>
      <div>Ready Platforms: ${tool.platformCapacity ?? 1}</div>
      <div>Reload: One platform every 3s</div>
    `;
  }

  if (tool.category === "bomb") {
    return `
      <div>Branch: ${tool.branchLabel}</div>
      <div>Cost: ${tool.price}€</div>
      ${tool.bombDamage != null ? `<div>Payload: ${tool.bombDamage}</div>` : ""}
      ${tool.bombCapacity != null ? `<div>Armed Bombs: ${tool.bombCapacity}</div>` : ""}
      <div>Cooldown: 3s after emptying the rack</div>
    `;
  }

  return `
    <div>Branch: ${tool.branchLabel}</div>
    <div>Base Slots: ${tool.slotCount ?? DEFAULT_SLOT_COUNT}</div>
    <div>Base Stack Size: ${tool.stackSize ?? DEFAULT_STACK_SIZE}</div>
  `;
}
