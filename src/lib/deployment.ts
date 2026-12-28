const DEFAULT_DEVELOPMENT_SCHOOL_ID = "core-academy";
const SCHOOL_ID_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

export interface DeploymentEnvironment {
  NODE_ENV?: string;
  CORE_SCHOOL_ID?: string;
}

/**
 * The app currently supports one school per deployment/database. Requiring
 * an explicit production ID prevents an operator from accidentally presenting
 * a shared prototype database as a multi-school service.
 */
export function resolveDeploymentSchoolId(env: DeploymentEnvironment): string {
  const configured = env.CORE_SCHOOL_ID?.trim().toLowerCase();

  if (env.NODE_ENV === "production" && !configured) {
    throw new Error(
      "CORE_SCHOOL_ID is required in production. The app uses one isolated school per deployment.",
    );
  }

  const schoolId = configured || DEFAULT_DEVELOPMENT_SCHOOL_ID;
  if (!SCHOOL_ID_PATTERN.test(schoolId)) {
    throw new Error(
      "CORE_SCHOOL_ID must be a lowercase slug using letters, numbers, and single hyphens (max 64 characters).",
    );
  }

  return schoolId;
}

export const DEPLOYMENT_SCHOOL_ID = resolveDeploymentSchoolId(process.env);

