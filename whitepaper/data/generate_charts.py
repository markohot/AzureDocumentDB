#!/usr/bin/env python3
"""
DocumentDB Performance vs Cost Chart Generator

This script generates scatter plots showing the relationship between Performance Score (x-axis)
and Cost (y-axis) for DocumentDB pricing tiers. Each CSV file generates one chart.
"""

import pandas as pd
import matplotlib.pyplot as plt
import os
import glob

def generate_chart(csv_file, show_ticks=True, show_tick_labels=True):
    """
    Generate a line chart from CSV data

    Args:
        csv_file (str): Path to CSV file
        show_ticks (bool): Whether to show axis tick marks
        show_tick_labels (bool): Whether to show axis tick labels
    """

    # Read CSV data
    df = pd.read_csv(csv_file)

    # Detect file type and set appropriate columns
    if 'storage-pricing' in csv_file:
        # Storage pricing chart
        x_data = df['Size(GiB)']
        y_data = df['Cost($)']
        x_label = 'Storage Size (GiB)'
        y_label = 'Cost ($)'
        x_tick_labels = x_data.astype(str)  # Show size values as labels
        show_custom_ticks = True
    else:
        # Performance cost charts
        x_data = df['Performance Score']
        y_data = df['Cost ($)']
        x_label = 'Performance'
        y_label = 'Cost ($)'
        x_tick_labels = df['Tier']
        show_custom_ticks = not show_tick_labels  # Only show custom ticks if labels are disabled

    # Create figure and axis
    plt.figure(figsize=(12, 8))

    # Create line graph with thicker line
    plt.plot(x_data, y_data, '-', alpha=0.8, color='steelblue', linewidth=6)

    # Always show axis labels (doubled in size)
    plt.xlabel(x_label, fontsize=28, fontweight='bold')
    plt.ylabel(y_label, fontsize=28, fontweight='bold')

    # Add chart title based on file type (doubled in size)
    if 'storage-pricing' in csv_file:
        plt.title('Storage Pricing', fontsize=32, fontweight='bold', pad=20)
    else:
        # All performance charts get the same title
        plt.title('Compute Pricing', fontsize=32, fontweight='bold', pad=20)

    # Add grid for better readability
    plt.grid(True, alpha=0.3, linestyle='-', linewidth=0.5)

    # Handle axis ticks based on file type
    if 'storage-pricing' in csv_file:
        if show_tick_labels:
            # For storage pricing, skip 2nd and 3rd data points in x-axis labels
            x_ticks = []
            x_labels_display = []
            y_ticks = []
            for i in range(len(x_data)):
                if i not in [1, 2, 3, 4, 5]:  # Skip index 1 and 2 (2nd and 3rd data points)
                    x_ticks.append(x_data.iloc[i])
                    x_labels_display.append(x_tick_labels.iloc[i])
                    y_ticks.append(y_data.iloc[i])

            plt.xticks(x_ticks, x_labels_display)  # No rotation
            plt.yticks(y_ticks)
            # Format y-axis to show dollar amounts properly
            plt.gca().yaxis.set_major_formatter(plt.FuncFormatter(lambda x, p: f'${x:.2f}'))
        else:
            # Hide all ticks and labels
            plt.xticks([])
            plt.yticks([])
    else:
        # For performance charts
        if show_tick_labels:
            plt.xticks(x_data, x_tick_labels, rotation=90)

            # For y-axis, skip the second tick label
            y_tick_labels = []
            for i, value in enumerate(y_data):
                if i == 1:  # Skip the second label (index 1)
                    y_tick_labels.append('')
                else:
                    y_tick_labels.append(f'${value:.0f}')

            plt.yticks(y_data, y_tick_labels)
        else:
            # Hide all ticks and labels
            plt.xticks([])
            plt.yticks([])

        if not show_ticks and show_tick_labels:
            # If we want labels but no ticks
            plt.tick_params(axis='both', which='both', length=0)

    # Add some styling
    plt.gca().spines['top'].set_visible(False)
    plt.gca().spines['right'].set_visible(False)
    plt.gca().spines['left'].set_linewidth(0.5)
    plt.gca().spines['bottom'].set_linewidth(0.5)

    # Adjust layout
    plt.tight_layout()

    # Save chart
    output_file = csv_file.replace('.csv', '_chart.png')
    plt.savefig(output_file, dpi=300, bbox_inches='tight', facecolor='white', edgecolor='none')
    print(f"Chart saved: {output_file}")

    # Close the figure to free memory
    plt.close()

    return output_file

def main():
    """
    Main function to process all CSV files and generate charts
    """

    # Configuration options - modify these to change chart appearance
    SHOW_TICKS = False        # Set to False to hide tick marks
    SHOW_TICK_LABELS = False   # Set to False to hide tick labels (numbers)

    # Find all performance-cost CSV files and storage-pricing CSV in current directory
    csv_files = glob.glob('performance-cost-*.csv') + glob.glob('storage-pricing.csv')

    if not csv_files:
        print("No performance-cost CSV files found in current directory.")
        print("Expected files: performance-cost-cpu-weighted.csv, performance-cost-equal-weights.csv, performance-cost-ram-weighted.csv")
        return

    print(f"Found {len(csv_files)} CSV files to process:")
    for file in csv_files:
        print(f"  - {file}")

    print(f"\nGenerating charts with settings:")
    print(f"  - Show tick marks: {SHOW_TICKS}")
    print(f"  - Show tick labels: {SHOW_TICK_LABELS}")
    print()

    # Generate chart for each CSV file
    generated_files = []
    for csv_file in sorted(csv_files):
        try:
            output_file = generate_chart(csv_file, show_ticks=SHOW_TICKS, show_tick_labels=SHOW_TICK_LABELS)
            generated_files.append(output_file)
        except Exception as e:
            print(f"Error processing {csv_file}: {e}")

    print(f"\nCompleted! Generated {len(generated_files)} charts:")
    for file in generated_files:
        print(f"  - {file}")

# Additional convenience functions for different chart styles
def generate_clean_charts():
    """Generate charts without ticks or labels"""
    csv_files = glob.glob('performance-cost-*.csv')
    for csv_file in csv_files:
        generate_chart(csv_file, show_ticks=False, show_tick_labels=False)

def generate_full_charts():
    """Generate charts with ticks and labels"""
    csv_files = glob.glob('performance-cost-*.csv')
    for csv_file in csv_files:
        generate_chart(csv_file, show_ticks=True, show_tick_labels=True)

if __name__ == "__main__":
    main()