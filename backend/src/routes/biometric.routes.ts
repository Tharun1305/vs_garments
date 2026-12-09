import os from "node:os";
import { Router } from "express";

export const biometricRouter = Router();

function getActiveLanInterface(): {
  hostIp: string;
  netmask: string;
  suggestedRouterIp: string;
  interfaceName: string;
} | null {
  const interfaces = os.networkInterfaces();
  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family === "IPv4" && !addr.internal) {
        const parts = addr.address.split(".");
        const suggestedRouterIp =
          parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.1` : "192.168.1.1";
        return {
          hostIp: addr.address,
          netmask: addr.netmask || "255.255.255.0",
          suggestedRouterIp,
          interfaceName: name,
        };
      }
    }
  }
  return null;
}

biometricRouter.get("/network-info", (_req, res) => {
  const lan = getActiveLanInterface();
  if (!lan) {
    res.json({
      detected: false,
      hostIp: null,
      netmask: null,
      suggestedRouterIp: "192.168.1.1",
      interfaceName: null,
    });
    return;
  }

  res.json({
    detected: true,
    ...lan,
  });
});
