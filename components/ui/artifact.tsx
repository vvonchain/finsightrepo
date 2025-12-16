import * as React from "react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { X, LucideIcon } from "lucide-react"

const Artifact = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      "rounded-lg border bg-card text-card-foreground shadow-sm",
      className
    )}
    {...props}
  />
))
Artifact.displayName = "Artifact"

const ArtifactHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex items-center justify-between gap-2 p-4 pb-3", className)}
    {...props}
  />
))
ArtifactHeader.displayName = "ArtifactHeader"

const ArtifactTitle = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn("text-sm font-semibold leading-none", className)}
    {...props}
  />
))
ArtifactTitle.displayName = "ArtifactTitle"

const ArtifactDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn("text-xs text-muted-foreground", className)}
    {...props}
  />
))
ArtifactDescription.displayName = "ArtifactDescription"

const ArtifactActions = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex items-center gap-1", className)}
    {...props}
  />
))
ArtifactActions.displayName = "ArtifactActions"

interface ArtifactActionProps extends React.ComponentProps<typeof Button> {
  tooltip?: string
  label?: string
  icon?: LucideIcon
}

const ArtifactAction = React.forwardRef<HTMLButtonElement, ArtifactActionProps>(
  ({ tooltip, label, icon: Icon, className, children, ...props }, ref) => {
    const button = (
      <Button
        ref={ref}
        variant="ghost"
        size="sm"
        className={cn("h-8 w-8 p-0", className)}
        aria-label={label}
        {...props}
      >
        {Icon && <Icon className="h-4 w-4" />}
        {children}
      </Button>
    )

    if (tooltip) {
      return (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>{button}</TooltipTrigger>
            <TooltipContent>{tooltip}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )
    }

    return button
  }
)
ArtifactAction.displayName = "ArtifactAction"

const ArtifactClose = React.forwardRef<
  HTMLButtonElement,
  React.ComponentProps<typeof Button>
>(({ className, ...props }, ref) => (
  <Button
    ref={ref}
    variant="ghost"
    size="sm"
    className={cn("h-8 w-8 p-0", className)}
    {...props}
  >
    <X className="h-4 w-4" />
  </Button>
))
ArtifactClose.displayName = "ArtifactClose"

const ArtifactContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("p-4 pt-0", className)}
    {...props}
  />
))
ArtifactContent.displayName = "ArtifactContent"

export {
  Artifact,
  ArtifactHeader,
  ArtifactTitle,
  ArtifactDescription,
  ArtifactActions,
  ArtifactAction,
  ArtifactClose,
  ArtifactContent,
}
