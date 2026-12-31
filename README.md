# ⚖️ Balloons DEX – bản mở rộng có bảo vệ

Sàn giao dịch phi tập trung (DEX) theo công thức `x · y = k`, đổi giữa ETH và token BAL (Balloons).

Dự án mở rộng bài [Build a DEX](https://speedrunethereum.com/challenge/dex) của Speedrun Ethereum: giữ nguyên công thức giá, mức phí 0.3% và các hàm cũ, bổ sung phần bảo vệ trước những kiểu tấn công mà lời giải mẫu mắc phải.

> Đồ án học tập trên testnet, chưa được kiểm toán. Không dùng với tiền thật.

| Contract | Địa chỉ trên Sepolia |
|---|---|
| DEX | [`0xb7Aa5FF048858fbadceC52a2B673D4b0e7678a39`](https://sepolia.etherscan.io/address/0xb7aa5ff048858fbadcec52a2b673d4b0e7678a39) |
| Balloons (BAL) | [`0x6AF56fE4f7D8703107FA026C8aF444694cc84CdE`](https://sepolia.etherscan.io/address/0x6af56fe4f7d8703107fa026c8af444694cc84cde) |

## Đã cải tiến gì?

"Bản gốc" ở đây là **lời giải mẫu trong README của challenge**, được giữ lại ở [`DEXOriginal.sol`](packages/hardhat/contracts/mocks/DEXOriginal.sol) để so sánh.

| Rủi ro | Bản gốc | Bản cải tiến ([`DEX.sol`](packages/hardhat/contracts/DEX.sol)) |
|---|---|---|
| Sandwich attack | Lệnh đổi chạy với bất kỳ giá nào | `swapEthForTokens`, `swapTokensForEth` hủy lệnh nếu nhận dưới mức tối thiểu |
| Re-entrancy khi rút vốn | `withdraw` gửi ETH trước, token sau | `nonReentrant` trên mọi hàm chuyển tiền, gửi ETH sau cùng |
| Bẫy lệch tỉ lệ khi góp vốn | Góp theo bất kỳ tỉ lệ nào | `addLiquidity` có `maxTokens` và `minLiquidity` |
| Bẫy làm tròn | Có thể góp tiền mà nhận 0 LP | Từ chối nếu phần LP bằng 0 |
| Lệnh chờ quá lâu | Không có hạn chót | Bốn hàm mới đều có `deadline` |

### Kết quả đo

Pool 5 ETH / 5 BAL, trên chain giả lập của Hardhat, chưa trừ gas.

**Sandwich** vào lệnh đổi 1 ETH (giá báo 0.8312 BAL, chấp nhận lệch 1%):

| Chen trước với | Hàm cũ: nạn nhân nhận | Hàm cũ: kẻ tấn công | Hàm mới: kẻ tấn công |
|---|---|---|---|
| 0.5 ETH | 0.6977 BAL | +0.1830 ETH | −0.0027 ETH |
| 1 ETH | 0.5940 BAL | +0.3174 ETH | −0.0050 ETH |
| 2 ETH | 0.4456 BAL | +0.4988 ETH | −0.0086 ETH |

**Re-entrancy**, An và kẻ tấn công mỗi bên góp 2.5 ETH + 2.5 BAL:

| Chen vào với | Bản gốc: kẻ tấn công lời | Bản gốc: ETH còn cho An | Bản cải tiến |
|---|---|---|---|
| 0.5 ETH | +0.4955 ETH | 2.0045 | Bị hủy |
| 1 ETH | +0.9931 ETH | 1.5069 | Bị hủy |
| 2 ETH | +1.9920 ETH | 0.5080 | Bị hủy |
| 2.5 ETH | +2.4925 ETH | 0.0075 | Bị hủy |

### Hạn chế

- Các hàm cũ (`ethToToken`, `tokenToEth`, `deposit`) vẫn còn trong contract để tương thích và vẫn có thể bị sandwich hoặc bẫy tỉ lệ. Giao diện web không gọi chúng.
- Đặt mức tối thiểu bằng 0 thì không được bảo vệ.
- Chỉ có một cặp ETH/BAL, không có TWAP, phần LP không phải token ERC-20.

## Chạy trên máy

Cần [Node.js](https://nodejs.org) ≥ 22.13, Yarn và Git.

```bash
yarn install
yarn chain                                      # terminal 1: chain local
yarn deploy                                     # terminal 2: deploy contract
NEXT_PUBLIC_USE_LOCAL_CHAIN=true yarn start     # terminal 3: http://localhost:3000
```

Nếu không đặt `NEXT_PUBLIC_USE_LOCAL_CHAIN=true`, web sẽ kết nối Sepolia.

## Test

```bash
yarn test                       # toàn bộ
yarn test --grep "Checkpoint"   # chức năng gốc của challenge
yarn test --grep "Security"     # sandwich, góp vốn, hạn chót, gas
yarn test --grep "Re-entrancy"  # cùng một cuộc tấn công trên bản gốc và bản cải tiến
```

## Deploy

```bash
yarn account                    # kiểm tra ví deploy và số dư
yarn deploy --network sepolia
yarn verify --network sepolia
```

Commit `packages/hardhat/deployments` và `packages/nextjs/contracts/deployedContracts.ts` sau khi deploy, rồi đưa web lên Vercel:

```bash
yarn vercel:login
yarn vercel --prod
```

Deploy contract trước, web sau: web cần địa chỉ và ABI của contract mới.

## Cấu trúc

```
packages/hardhat/contracts/DEX.sol              contract chính
packages/hardhat/contracts/mocks/               bản gốc và contract tấn công, chỉ dùng để test
packages/hardhat/test/                          test chức năng, bảo mật, re-entrancy
packages/nextjs/app/dex/                        giao diện đổi tiền và góp vốn
packages/nextjs/utils/dex.ts                    tính giá báo và các giới hạn
```

Xây dựng bằng [Scaffold-ETH 2](https://scaffoldeth.io). Giấy phép: [MIT](LICENCE).
