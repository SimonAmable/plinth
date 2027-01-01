export interface Tool {
  name: string
  title: string
  description: string
  input: any
  read?: boolean
  where?: 'node'
}
export const TOOLS: Tool[]
