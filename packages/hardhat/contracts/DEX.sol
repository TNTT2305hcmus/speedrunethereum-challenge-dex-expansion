// SPDX-License-Identifier: MIT
pragma solidity 0.8.20; //Do not change the solidity version as it negatively impacts submission grading

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * Constant product (x * y = k) exchange for one ETH/ERC-20 pair.
 *
 * init, ethToToken, tokenToEth, deposit and withdraw are the functions the challenge asks for.
 * swapEthForTokens, swapTokensForEth, addLiquidity and removeLiquidity do the same work, but let the caller
 * set limits (minimum received, maximum paid, deadline). Prefer them: the basic versions accept any price.
 */
contract DEX is ReentrancyGuard {
    /////////////////
    /// Errors //////
    /////////////////

    error DexAlreadyInitialized();
    error TokenTransferFailed();
    error InvalidEthAmount();
    error InvalidTokenAmount();
    error InsufficientTokenBalance(uint256 available, uint256 required);
    error InsufficientTokenAllowance(uint256 available, uint256 required);
    error EthTransferFailed(address to, uint256 amount);
    error InsufficientLiquidity(uint256 available, uint256 required);
    error DeadlineExpired(uint256 deadline, uint256 currentTime);
    error SlippageExceeded(uint256 received, uint256 minimum);
    error TooManyTokensRequired(uint256 required, uint256 maximum);
    error ZeroLiquidityMinted();

    //////////////////////
    /// State Variables //
    //////////////////////

    IERC20 public immutable token;
    uint256 public totalLiquidity;
    mapping(address => uint256) public liquidity;

    ////////////////
    /// Events /////
    ////////////////

    event EthToTokenSwap(address swapper, uint256 tokenOutput, uint256 ethInput);
    event TokenToEthSwap(address swapper, uint256 tokensInput, uint256 ethOutput);
    event LiquidityProvided(address liquidityProvider, uint256 liquidityMinted, uint256 ethInput, uint256 tokensInput);
    event LiquidityRemoved(
        address liquidityRemover,
        uint256 liquidityWithdrawn,
        uint256 tokensOutput,
        uint256 ethOutput
    );

    /////////////////
    /// Modifiers ///
    /////////////////

    /// Rejects a transaction that waited too long and would run at an outdated price
    modifier beforeDeadline(uint256 deadline) {
        if (block.timestamp > deadline) revert DeadlineExpired(deadline, block.timestamp);
        _;
    }

    ///////////////////
    /// Constructor ///
    ///////////////////

    constructor(address tokenAddr) {
        token = IERC20(tokenAddr);
    }

    ///////////////////
    /// Functions /////
    ///////////////////

    // Every function that moves funds is nonReentrant. Guarding only withdraw() would not be enough:
    // the attack re-enters through a swap function, not through withdraw() itself.

    function init(uint256 tokens) public payable nonReentrant returns (uint256 initialLiquidity) {
        // The pool can only be initialized once
        if (totalLiquidity != 0) revert DexAlreadyInitialized();

        // ETH arrives before the function body runs, so the balance already includes msg.value
        initialLiquidity = address(this).balance;
        totalLiquidity = initialLiquidity;
        liquidity[msg.sender] = initialLiquidity;

        if (!token.transferFrom(msg.sender, address(this), tokens)) revert TokenTransferFailed();
        return initialLiquidity;
    }

    /// Constant product (x * y = k) output for `xInput`, keeping a 0.3% fee (997/1000) in the pool
    function price(uint256 xInput, uint256 xReserves, uint256 yReserves) public pure returns (uint256 yOutput) {
        uint256 xInputWithFee = xInput * 997;
        uint256 numerator = xInputWithFee * yReserves;
        uint256 denominator = (xReserves * 1000) + xInputWithFee;
        return numerator / denominator;
    }

    function getLiquidity(address lp) public view returns (uint256 lpLiquidity) {
        return liquidity[lp];
    }

    ////////////////////////////
    /// Basic functions ////////
    ////////////////////////////

    function ethToToken() public payable nonReentrant returns (uint256 tokenOutput) {
        return _ethToToken(0);
    }

    function tokenToEth(uint256 tokenInput) public nonReentrant returns (uint256 ethOutput) {
        return _tokenToEth(tokenInput, 0);
    }

    function deposit() public payable nonReentrant returns (uint256 tokensDeposited) {
        (tokensDeposited, ) = _deposit(type(uint256).max, 0);
    }

    function withdraw(uint256 amount) public nonReentrant returns (uint256 ethAmount, uint256 tokenAmount) {
        return _withdraw(amount, 0, 0);
    }

    ////////////////////////////
    /// Protected functions ////
    ////////////////////////////

    // The limits must be worked out by the caller before sending the transaction (quote minus tolerance).
    // The contract cannot do it: when it runs, the price may already have been manipulated.

    /// Swap ETH for tokens, or revert if fewer than `minTokensOut` would be received (sandwich protection)
    function swapEthForTokens(
        uint256 minTokensOut,
        uint256 deadline
    ) external payable nonReentrant beforeDeadline(deadline) returns (uint256 tokenOutput) {
        return _ethToToken(minTokensOut);
    }

    /// Swap tokens for ETH, or revert if less than `minEthOut` would be received (sandwich protection)
    function swapTokensForEth(
        uint256 tokenInput,
        uint256 minEthOut,
        uint256 deadline
    ) external nonReentrant beforeDeadline(deadline) returns (uint256 ethOutput) {
        return _tokenToEth(tokenInput, minEthOut);
    }

    /// Add liquidity, or revert if the pool ratio was moved away from what the caller expected.
    /// Both limits matter: `minLiquidity` catches extra ETH in the pool, `maxTokens` catches extra tokens.
    function addLiquidity(
        uint256 maxTokens,
        uint256 minLiquidity,
        uint256 deadline
    )
        external
        payable
        nonReentrant
        beforeDeadline(deadline)
        returns (uint256 tokensDeposited, uint256 liquidityMinted)
    {
        return _deposit(maxTokens, minLiquidity);
    }

    /// Remove liquidity, or revert if the mix of ETH and tokens is not what the caller expected
    function removeLiquidity(
        uint256 amount,
        uint256 minEthOut,
        uint256 minTokensOut,
        uint256 deadline
    ) external nonReentrant beforeDeadline(deadline) returns (uint256 ethAmount, uint256 tokenAmount) {
        return _withdraw(amount, minEthOut, minTokensOut);
    }

    ////////////////////////////
    /// Internal functions /////
    ////////////////////////////

    function _ethToToken(uint256 minTokensOut) internal returns (uint256 tokenOutput) {
        if (msg.value == 0) revert InvalidEthAmount();

        // Reserve before this swap: the incoming ETH is already in the balance
        uint256 ethReserve = address(this).balance - msg.value;
        uint256 tokenReserve = token.balanceOf(address(this));
        tokenOutput = price(msg.value, ethReserve, tokenReserve);
        if (tokenOutput < minTokensOut) revert SlippageExceeded(tokenOutput, minTokensOut);

        if (!token.transfer(msg.sender, tokenOutput)) revert TokenTransferFailed();
        emit EthToTokenSwap(msg.sender, tokenOutput, msg.value);
        return tokenOutput;
    }

    function _tokenToEth(uint256 tokenInput, uint256 minEthOut) internal returns (uint256 ethOutput) {
        if (tokenInput == 0) revert InvalidTokenAmount();

        uint256 bal = token.balanceOf(msg.sender);
        if (bal < tokenInput) revert InsufficientTokenBalance(bal, tokenInput);
        uint256 allow = token.allowance(msg.sender, address(this));
        if (allow < tokenInput) revert InsufficientTokenAllowance(allow, tokenInput);

        uint256 tokenReserve = token.balanceOf(address(this));
        ethOutput = price(tokenInput, tokenReserve, address(this).balance);
        if (ethOutput < minEthOut) revert SlippageExceeded(ethOutput, minEthOut);

        if (!token.transferFrom(msg.sender, address(this), tokenInput)) revert TokenTransferFailed();
        (bool sent, ) = msg.sender.call{ value: ethOutput }("");
        if (!sent) revert EthTransferFailed(msg.sender, ethOutput);

        emit TokenToEthSwap(msg.sender, tokenInput, ethOutput);
        return ethOutput;
    }

    function _deposit(
        uint256 maxTokens,
        uint256 minLiquidity
    ) internal returns (uint256 tokenDeposit, uint256 liquidityMinted) {
        if (msg.value == 0) revert InvalidEthAmount();

        uint256 ethReserve = address(this).balance - msg.value;
        uint256 tokenReserve = token.balanceOf(address(this));

        // Keep the pool ratio: tokens needed for this much ETH, +1 wei to round up
        tokenDeposit = ((msg.value * tokenReserve) / ethReserve) + 1;
        if (tokenDeposit > maxTokens) revert TooManyTokensRequired(tokenDeposit, maxTokens);

        // Rounds down, so in a nearly empty pool it can reach 0: the deposit would be lost to the other LPs
        liquidityMinted = (msg.value * totalLiquidity) / ethReserve;
        if (liquidityMinted == 0) revert ZeroLiquidityMinted();
        if (liquidityMinted < minLiquidity) revert SlippageExceeded(liquidityMinted, minLiquidity);

        uint256 bal = token.balanceOf(msg.sender);
        if (bal < tokenDeposit) revert InsufficientTokenBalance(bal, tokenDeposit);
        uint256 allow = token.allowance(msg.sender, address(this));
        if (allow < tokenDeposit) revert InsufficientTokenAllowance(allow, tokenDeposit);

        liquidity[msg.sender] += liquidityMinted;
        totalLiquidity += liquidityMinted;

        if (!token.transferFrom(msg.sender, address(this), tokenDeposit)) revert TokenTransferFailed();
        emit LiquidityProvided(msg.sender, liquidityMinted, msg.value, tokenDeposit);
    }

    function _withdraw(
        uint256 amount,
        uint256 minEthOut,
        uint256 minTokensOut
    ) internal returns (uint256 ethAmount, uint256 tokenAmount) {
        uint256 availableLp = liquidity[msg.sender];
        if (availableLp < amount) revert InsufficientLiquidity(availableLp, amount);

        uint256 ethReserve = address(this).balance;
        uint256 tokenReserve = token.balanceOf(address(this));

        // Your share of each reserve is proportional to your share of the liquidity
        ethAmount = (amount * ethReserve) / totalLiquidity;
        tokenAmount = (amount * tokenReserve) / totalLiquidity;
        if (ethAmount < minEthOut) revert SlippageExceeded(ethAmount, minEthOut);
        if (tokenAmount < minTokensOut) revert SlippageExceeded(tokenAmount, minTokensOut);

        liquidity[msg.sender] -= amount;
        totalLiquidity -= amount;

        // Tokens first, ETH last: sending ETH runs the receiver's code, so by then both reserves must be final.
        // Second layer behind nonReentrant; not enough alone for tokens that also call the receiver (ERC-777).
        if (!token.transfer(msg.sender, tokenAmount)) revert TokenTransferFailed();
        (bool sent, ) = msg.sender.call{ value: ethAmount }("");
        if (!sent) revert EthTransferFailed(msg.sender, ethAmount);

        emit LiquidityRemoved(msg.sender, amount, tokenAmount, ethAmount);
    }
}
