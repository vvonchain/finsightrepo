import fs from 'fs/promises'
import path from 'path'
import crypto from 'crypto'

/**
 * Evidence File Manager
 * Handles secure copying of evidence files from staging to approved immutable storage
 */

export interface CopyResult {
  success: boolean
  approvedPath: string
  checksum: string
  filesCopied: number
  error?: string
}

/**
 * Calculate SHA-256 checksum for a directory
 * Creates a hash of all file contents in sorted order
 */
export async function calculateDirectoryChecksum(dirPath: string): Promise<string> {
  const hash = crypto.createHash('sha256')
  
  try {
    const files = await fs.readdir(dirPath)
    const sortedFiles = files.sort()
    
    for (const file of sortedFiles) {
      const filePath = path.join(dirPath, file)
      const stat = await fs.stat(filePath)
      
      if (stat.isFile()) {
        const content = await fs.readFile(filePath)
        hash.update(file) // Include filename
        hash.update(content)
      }
    }
    
    return hash.digest('hex')
  } catch (error) {
    console.error('[Checksum] Error calculating directory checksum:', error)
    throw error
  }
}

/**
 * Calculate SHA-256 checksum for a single file
 */
export async function calculateFileChecksum(filePath: string): Promise<string> {
  const content = await fs.readFile(filePath)
  return crypto.createHash('sha256').update(content).digest('hex')
}

/**
 * Copy evidence directory from staging to approved immutable storage
 * Returns the new directory path and checksum
 */
export async function copyEvidenceToApproved(
  insightId: number,
  stagingDirName: string
): Promise<CopyResult> {
  try {
    const stagingPath = path.join(process.cwd(), 'evidence-staging', stagingDirName)
    const approvedBasePath = path.join(process.cwd(), 'evidence-approved')
    const approvedPath = path.join(approvedBasePath, stagingDirName)
    
    // Verify staging directory exists
    try {
      await fs.access(stagingPath)
    } catch {
      return {
        success: false,
        approvedPath: '',
        checksum: '',
        filesCopied: 0,
        error: `Staging directory not found: ${stagingPath}`
      }
    }
    
    // Create evidence-approved directory if it doesn't exist
    try {
      await fs.access(approvedBasePath)
    } catch {
      await fs.mkdir(approvedBasePath, { recursive: true })
      console.log('[Evidence] Created evidence-approved directory')
    }
    
    // Check if approved directory already exists
    try {
      await fs.access(approvedPath)
      console.log('[Evidence] Approved directory already exists, will overwrite')
      await fs.rm(approvedPath, { recursive: true })
    } catch {
      // Directory doesn't exist, which is expected for first approval
    }
    
    // Copy entire directory recursively
    await fs.cp(stagingPath, approvedPath, { recursive: true })
    
    // Count files copied
    const files = await fs.readdir(approvedPath)
    const fileCount = files.filter(async (file) => {
      const filePath = path.join(approvedPath, file)
      const stat = await fs.stat(filePath)
      return stat.isFile()
    }).length
    
    // Calculate checksum of approved directory
    const checksum = await calculateDirectoryChecksum(approvedPath)
    
    console.log(`[Evidence] Copied ${fileCount} files from staging to approved`)
    console.log(`[Evidence] Approved path: ${approvedPath}`)
    console.log(`[Evidence] Checksum: ${checksum}`)
    
    return {
      success: true,
      approvedPath: `evidence-approved/${stagingDirName}`,
      checksum,
      filesCopied: fileCount
    }
    
  } catch (error) {
    console.error('[Evidence] Error copying to approved storage:', error)
    return {
      success: false,
      approvedPath: '',
      checksum: '',
      filesCopied: 0,
      error: error instanceof Error ? error.message : 'Unknown error'
    }
  }
}

/**
 * Verify checksum of approved evidence directory
 * Returns true if checksum matches, false otherwise
 */
export async function verifyEvidenceChecksum(
  approvedPath: string,
  expectedChecksum: string
): Promise<boolean> {
  try {
    const fullPath = path.join(process.cwd(), approvedPath)
    const actualChecksum = await calculateDirectoryChecksum(fullPath)
    
    const matches = actualChecksum === expectedChecksum
    
    if (!matches) {
      console.error('[Evidence] CHECKSUM MISMATCH!')
      console.error(`  Expected: ${expectedChecksum}`)
      console.error(`  Actual:   ${actualChecksum}`)
      console.error(`  Path:     ${fullPath}`)
    }
    
    return matches
  } catch (error) {
    console.error('[Evidence] Error verifying checksum:', error)
    return false
  }
}

/**
 * Get the staging directory name for an insight
 */
export async function getStagingDirectoryName(insightId: number): Promise<string | null> {
  try {
    const stagingBasePath = path.join(process.cwd(), 'evidence-staging')
    const files = await fs.readdir(stagingBasePath)
    
    // Find directory that matches pattern: insight_{id}_*
    const pattern = new RegExp(`^insight_${insightId}_`)
    const matchingDir = files.find(file => pattern.test(file))
    
    if (!matchingDir) {
      console.error(`[Evidence] No staging directory found for insight ${insightId}`)
      return null
    }
    
    return matchingDir
  } catch (error) {
    console.error('[Evidence] Error finding staging directory:', error)
    return null
  }
}
