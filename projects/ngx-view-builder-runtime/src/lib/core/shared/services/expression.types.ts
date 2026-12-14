export interface IJexlFunctionDescriptor {
  name: string;

  args: string[];

  description: string;

  example?: string;

  isCustom?: boolean;
}

export interface IJexlFunctionRegistration extends IJexlFunctionDescriptor {
  handler: (...args: any[]) => unknown;
}
