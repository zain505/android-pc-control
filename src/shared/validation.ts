import { z } from 'zod';

const wifiSerialPattern = /^\d{1,3}(?:\.\d{1,3}){3}:\d+$/;

export const DeviceSerialSchema = z
  .string()
  .trim()
  .min(1, 'Device serial is required.')
  .max(128, 'Device serial is too long.')
  .regex(/^[A-Za-z0-9._:-]+$/, 'Device serial contains unsupported characters.')
  .refine((value) => !wifiSerialPattern.test(value), 'Use a USB-connected device.');

export const ScrcpyInputModeSchema = z.enum(['sdk', 'uhid']);

export const ExecutablePathSchema = z
  .string()
  .trim()
  .max(500, 'Executable path is too long.')
  .optional()
  .default('');

export const ScrcpyOptionsSchema = z.object({
  serial: DeviceSerialSchema,
  maxSize: z.number().int().min(240).max(4096).optional(),
  bitRateMbps: z.number().int().min(1).max(100).optional(),
  maxFps: z.number().int().min(1).max(240).optional(),
  videoBufferMs: z.number().int().min(0).max(1000).optional(),
  rotation: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).optional(),
  keyboardMode: ScrcpyInputModeSchema.default('uhid'),
  mouseMode: ScrcpyInputModeSchema.default('sdk'),
  fullscreen: z.boolean(),
  stayAwake: z.boolean()
});

export const DefaultScrcpyOptionsSchema = ScrcpyOptionsSchema.omit({ serial: true });

export const SettingsUpdateSchema = z
  .object({
    adbPath: ExecutablePathSchema,
    scrcpyPath: ExecutablePathSchema,
    defaultScrcpyOptions: DefaultScrcpyOptionsSchema.optional()
  })
  .partial();

export function validationErrorMessage(error: z.ZodError): string {
  return error.issues.map((issue) => issue.message).join(' ');
}
