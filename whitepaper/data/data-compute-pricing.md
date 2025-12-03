Core 	Ram	Cost	Name
1	2	18	M10
2	4	72	M20
2	8	360	M30
4	16	720	M40
8	32	1441	M50
16	64	2882	M60
32	128	5764	M70
64	256	11529	M80

Performance-to-Cost Analysis

  Performance Score Calculation:
  - Core weight: 1.0 (CPU intensive workloads)
  - RAM weight: 0.5 (memory requirements)
  - Performance Score = (Cores × 1.0) + (RAM × 0.5)

   Tier | Cores | RAM (GB) | Cost ($) | Performance Score | Cost per Performance Point | Cost Efficiency Rank 
   M10  | 1     | 2        | 18       | 2.0               | $9.00                      | 1             
   M20  | 2     | 4        | 72       | 4.0               | $18.00                     | 2                    
   M30  | 2     | 8        | 360      | 6.0               | $60.00                     | 7                    
   M40  | 4     | 16       | 720      | 12.0              | $60.00                     | 7                    
   M50  | 8     | 32       | 1441     | 24.0              | $60.04                     | 8                    
   M60  | 16    | 64       | 2882     | 48.0              | $60.04                     | 8                    
   M70  | 32    | 128      | 5764     | 96.0              | $60.04                     | 8                    
   M80  | 64    | 256      | 11529    | 192.0             | $60.05                     | 8                    

  Key Insights:
  - M10 and M20 offer the best cost efficiency for small workloads
  - M30-M80 have nearly identical cost per performance point (~$60), indicating consistent pricing
  - Price scaling is linear from M30 onwards, suggesting predictable cost planning
  - Sweet spot appears to be M20 for cost-conscious deployments or M40+ for production workloads
---
 Performance-to-Cost Analysis (Equal Weights)

  Performance Score Calculation:
  - Core weight: 1.0 (processing power)
  - RAM weight: 1.0 (memory capacity)
  - Performance Score = (Cores × 1.0) + (RAM × 1.0)

   Tier | Cores | RAM (GB) | Cost ($) | Performance Score | Cost per Performance Point | Cost Efficiency Rank 
   M10  | 1     | 2        | 18       | 3.0               | $6.00                      | 1             
   M20  | 2     | 4        | 72       | 6.0               | $12.00                     | 2                    
   M30  | 2     | 8        | 360      | 10.0              | $36.00                     | 6                    
   M40  | 4     | 16       | 720      | 20.0              | $36.00                     | 6                    
   M50  | 8     | 32       | 1441     | 40.0              | $36.03                     | 7                    
   M60  | 16    | 64       | 2882     | 80.0              | $36.03                     | 7                    
   M70  | 32    | 128      | 5764     | 160.0             | $36.03                     | 7                    
   M80  | 64    | 256      | 11529    | 320.0             | $36.03                     | 7                    

  Key Insights:
  - M10 offers exceptional value at $6.00 per performance point
  - M20 provides good cost efficiency for small to medium workloads
  - M30-M80 maintain consistent pricing at ~$36 per performance point
  - Clear pricing tiers: Entry level (M10-M20) vs. Production level (M30+)
  - Predictable scaling: 2x performance increase roughly equals 2x cost from M30 onwards

  This equal weighting shows DocumentDB's competitive entry-level pricing with consistent, predictable scaling for enterprise workloads.


  Performance-to-Cost Analysis (RAM-Weighted)

  Performance Score Calculation:
  - Core weight: 1.0 (processing power)
  - RAM weight: 2.0 (memory capacity - higher importance)
  - Performance Score = (Cores × 1.0) + (RAM × 2.0)

   Tier | Cores | RAM (GB) | Cost ($) | Performance Score | Cost per Performance Point | Cost Efficiency Rank 
   M10  | 1     | 2        | 18       | 5.0               | $3.60                      | 1             
   M20  | 2     | 4        | 72       | 10.0              | $7.20                      | 2                    
   M30  | 2     | 8        | 360      | 18.0              | $20.00                     | 3                    
   M40  | 4     | 16       | 720      | 36.0              | $20.00                     | 3                    
   M50  | 8     | 32       | 1441     | 72.0              | $20.01                     | 5                    
   M60  | 16    | 64       | 2882     | 144.0             | $20.01                     | 5                    
   M70  | 32    | 128      | 5764     | 288.0             | $20.01                     | 5                    
   M80  | 64    | 256      | 11529    | 576.0             | $20.02                     | 5                    

  Key Insights:
  - M10 delivers outstanding value at $3.60 per performance point for memory-intensive workloads
  - M20 remains highly cost-effective for small applications requiring more memory
  - M30-M80 show excellent consistency at ~$20 per performance point
  - Memory-focused pricing reveals DocumentDB's strength for data-heavy applications
  - Linear scaling from M30+ makes capacity planning straightforward for growing datasets

  This RAM-weighted analysis highlights DocumentDB's competitive advantage for memory-intensive workloads like document processing, caching, and large dataset operations.